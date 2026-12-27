using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using Autodesk.Revit.UI;
using Autodesk.Revit.DB;
using Autodesk.Revit.Attributes;
using Autodesk.Revit.DB.Structure;
using Microsoft.Win32;
using static Arqon.Revit.Profile;

namespace Arqon.Revit;

[Transaction(TransactionMode.Manual)]
public class Import : IExternalCommand
{
    public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
    {
        try
        {
            var ui = data.Application.ActiveUIDocument;
            var model = new Adapter(ui.Document);
            var dialog = new OpenFileDialog { Filter = "Arqon Bridge|*.json" };
            if (dialog.ShowDialog() != true) return Result.Cancelled;
            var input = Read<Snapshot>(dialog.FileName);
            var rows = Validate(input);
            var path = dialog.FileName + ".types.json";
            var map = File.Exists(path) ? Read<Dictionary<string, TypeInfo>>(path) : new();
            var plan = model.Plan(rows, map);
            var detail = string.Join("\n", plan.Values.Select(x => x.FamilyName + " / " + x.Name).Distinct());
            if (TaskDialog.Show("Arqon", $"Create {rows.Length} new elements on {ui.Document.ActiveView.GenLevel.Name}?\nRepeated imports can create duplicates. No existing elements will be updated.\n" + detail,
                TaskDialogCommonButtons.Ok | TaskDialogCommonButtons.Cancel, TaskDialogResult.Cancel) != TaskDialogResult.Ok)
                return Result.Cancelled;
            var created = model.Create(rows, plan);
            try { ui.Selection.SetElementIds(created); } catch (Autodesk.Revit.Exceptions.InvalidOperationException) { TaskDialog.Show("Arqon", "Import committed. New elements could not be selected."); }
            return Result.Succeeded;
        }
        catch (Exception e) { message = e.Message; return Result.Failed; }
    }
}

[Transaction(TransactionMode.ReadOnly)]
public class Export : IExternalCommand
{
    public Result Execute(ExternalCommandData data, ref string message, ElementSet elements)
    {
        try
        {
            var ui = data.Application.ActiveUIDocument;
            var model = new Adapter(ui.Document);
            var selection = ui.Selection.GetElementIds().Select(id => ui.Document.GetElement(id)).ToList();
            var snapshot = model.Export(selection, out var types);
            var dialog = new SaveFileDialog { Filter = "Arqon Bridge|*.json", FileName = "selection.json" };
            if (dialog.ShowDialog() != true) return Result.Cancelled;
            var path = dialog.FileName;
            Check(!File.Exists(path) && !File.Exists(path + ".types.json"), "Choose a new file name.");
            Save(path + ".types.json", types);
            try { Save(path, snapshot); } catch { File.Delete(path + ".types.json"); throw; }
            return Result.Succeeded;
        }
        catch (Exception e) { message = e.Message; return Result.Failed; }
    }
}

internal sealed class Adapter
{
    readonly Document doc;
    readonly Level level;
    readonly int z, height;
    internal Adapter(Document document)
    {
        doc = document;
        level = doc.ActiveView.GenLevel ?? throw new InvalidOperationException("Open a plan view.");
        z = Mm(level.ProjectElevation);
        var next = new FilteredElementCollector(doc).OfClass(typeof(Level)).Cast<Level>()
            .Where(l => l.ProjectElevation > level.ProjectElevation).OrderBy(l => l.ProjectElevation).FirstOrDefault();
        height = next == null ? throw new InvalidOperationException("A level above the active plan is required.") : Mm(next.ProjectElevation) - z;
    }
    static string Key(Element e) => "E" + e.UniqueId.Replace('-', '_');
    static double Param(Element e, BuiltInParameter p) => e.get_Parameter(p)?.AsDouble() ?? throw new InvalidOperationException("Missing " + p);
    static int Thickness(FloorType f) => Mm(f.GetCompoundStructure()?.GetWidth() ?? 0);
    static double Width(FamilySymbol s) => Param(s, BuiltInParameter.DOOR_WIDTH);
    static double Height(FamilySymbol s) => Param(s, BuiltInParameter.DOOR_HEIGHT);
    static string CategoryOf(FamilySymbol s) => s.Category.Id.Value switch
    {
        (long)BuiltInCategory.OST_Doors => "door",
        (long)BuiltInCategory.OST_Windows => "window",
        _ => throw new InvalidOperationException("Only windows and doors are supported.")
    };
    TypeInfo Info(ElementType t) => new(t.FamilyName, t.Name, t.GetMaterialIds(false)
        .Select(id => doc.GetElement(id).Name).OrderBy(x => x, StringComparer.Ordinal).ToArray());
    bool Matches(ElementType t, Row e, Row? host, TypeInfo? mapping)
    {
        if (mapping != null && (t.FamilyName != mapping.Family || t.Name != mapping.Name ||
            !Info(t).Materials.SequenceEqual(mapping.Materials.OrderBy(x => x, StringComparer.Ordinal)))) return false;
        try
        {
            return t switch
            {
                WallType w when e.Kind == "wall" => w.Kind == WallKind.Basic && Mm(w.Width) == Math.Min(e.W, e.D),
                FloorType f when e.Kind == "slab" => Thickness(f) == e.H,
                FamilySymbol s when host != null => CategoryOf(s) == e.Kind && s.Family.FamilyPlacementType == FamilyPlacementType.OneLevelBasedHosted
                    && Mm(Width(s)) == (host.Axis == 0 ? e.W : e.D) && Mm(Height(s)) == e.H,
                _ => false
            };
        }
        catch (InvalidDataException) { return false; }
        catch (InvalidOperationException) { return false; }
    }
    internal Dictionary<string, ElementType> Plan(Row[] rows, Dictionary<string, TypeInfo> mapping)
    {
        Check(rows[0].Elevation == z && rows[0].FloorHeight == height, "Active level or next level does not match.");
        var ids = rows.ToDictionary(x => x.Id);
        Check(mapping.All(kv => kv.Value != null && rows.Any(r => r.ExternalId == kv.Key)), "Unknown or missing type mapping.");
        var types = new FilteredElementCollector(doc).WhereElementIsElementType().OfType<ElementType>()
            .Where(t => t is WallType or FloorType || t is FamilySymbol sym && sym.Category?.Id.Value is (long)BuiltInCategory.OST_Doors or (long)BuiltInCategory.OST_Windows).ToList();
        var result = new Dictionary<string, ElementType>();
        foreach (var e in rows)
        {
            var candidates = types.Where(t => Matches(t, e, e.Host == null ? null : ids[e.Host], mapping.GetValueOrDefault(e.ExternalId))).Take(2).ToList();
            Check(candidates.Count == 1, e.Id + ": expected one matching loaded type. Check dimensions and .types.json.");
            result.Add(e.Id, candidates.Single());
        }
        return result;
    }
    internal ICollection<ElementId> Create(Row[] rows, Dictionary<string, ElementType> types)
    {
        using var tx = new Transaction(doc, "Arqon · import level");
        Check(tx.Start() == TransactionStatus.Started, "Cannot start transaction.");
        var created = new Dictionary<string, Element>();
        XYZ P(int x, int y) => new(Ft(x), Ft(y), level.ProjectElevation);
        foreach (var e in rows)
        {
            var type = types[e.Id];
            int x = e.Min[0], y = e.Min[1], X = e.Max[0], Y = e.Max[1];
            if (e.Kind == "wall")
            {
                var line = e.Axis == 0 ? Line.CreateBound(P(x, e.Mid(1)), P(X, e.Mid(1))) : Line.CreateBound(P(e.Mid(0), y), P(e.Mid(0), Y));
                var wall = Wall.Create(doc, line, type.Id, level.Id, Ft(e.H), Ft(e.Min[2] - z), false, false);
                WallUtils.DisallowWallJoinAtEnd(wall, 0); WallUtils.DisallowWallJoinAtEnd(wall, 1);
                created[e.Id] = wall;
            }
            else if (e.Kind == "slab")
            {
                var points = new[] { P(x, y), P(X, y), P(X, Y), P(x, Y), P(x, y) };
                var loop = CurveLoop.Create(Enumerable.Range(0, 4).Select(i => (Curve)Line.CreateBound(points[i], points[i + 1])).ToList());
                created[e.Id] = Floor.Create(doc, new[] { loop }, type.Id, level.Id);
            }
            else
            {
                var symbol = (FamilySymbol)type;
                if (!symbol.IsActive) symbol.Activate();
                doc.Regenerate();
                var point = new XYZ(Ft(x) + Ft(e.W) / 2, Ft(y) + Ft(e.D) / 2, Ft(e.Min[2]));
                var instance = doc.Create.NewFamilyInstance(point, symbol, created[e.Host!], level, StructuralType.NonStructural);
                var sill = instance.get_Parameter(BuiltInParameter.INSTANCE_SILL_HEIGHT_PARAM);
                if (sill != null && !sill.IsReadOnly) sill.Set(Ft(e.Min[2] - z));
                created[e.Id] = instance;
            }
        }
        doc.Regenerate();
        var actual = Export(created.Values.ToList(), out _).Elements.ToDictionary(e => e.ExternalId);
        foreach (var e in rows)
        {
            var v = actual[created[e.Id].UniqueId];
            Check(v.Kind == e.Kind && v.Min.SequenceEqual(e.Min) && v.Max.SequenceEqual(e.Max)
                && (e.Host == null || v.Host == Key(created[e.Host])), e.Id + ": geometry mismatch. Import cancelled.");
        }
        var result = created.Values.Select(x => x.Id).ToList();
        Check(tx.Commit() == TransactionStatus.Committed, "Revit did not commit this import.");
        return result;
    }
    internal Snapshot Export(List<Element> selected, out Dictionary<string, TypeInfo> types)
    {
        Check(selected.Count is > 0 and <= 4096, "Select walls or a slab in the active plan.");
        var all = selected.ToDictionary(x => x.Id);
        foreach (var wall in selected.OfType<Wall>())
            foreach (var id in wall.FindInserts(true, true, true, true)) all[id] = doc.GetElement(id);
        var rows = new List<Row>();
        types = new();
        foreach (var e in all.Values.OrderBy(e => e is FamilyInstance))
        {
            Check(e.LevelId == level.Id, "Only one active level is supported.");
            Row Make(string kind, int[] min, int[] max, string? host = null) => new(e.UniqueId, Key(e), kind, Key(level), z, height, min, max, host);
            if (e is Wall w && w.Location is LocationCurve loc && loc.Curve is Line line)
            {
                Check(w.WallType.Kind == WallKind.Basic && !w.IsStackedWallMember && w.CrossSection == WallCrossSection.Vertical
                    && w.SketchId == ElementId.InvalidElementId && w.get_Parameter(BuiltInParameter.WALL_KEY_REF_PARAM).AsInteger() == 0
                    && w.get_Parameter(BuiltInParameter.WALL_HEIGHT_TYPE).AsElementId() == ElementId.InvalidElementId
                    && (w.get_Parameter(BuiltInParameter.WALL_TOP_IS_ATTACHED)?.AsInteger() ?? 0) == 0
                    && (w.get_Parameter(BuiltInParameter.WALL_BOTTOM_IS_ATTACHED)?.AsInteger() ?? 0) == 0,
                    "Use unconnected, vertical, centre-line basic walls without profile edits.");
                var a = line.GetEndPoint(0); var b = line.GetEndPoint(1);
                int x = Mm(a.X), y = Mm(a.Y), X = Mm(b.X), Y = Mm(b.Y), t = Mm(w.Width);
                Check((x == X) != (y == Y) && t % 2 == 0 && Math.Max(Math.Abs(X - x), Math.Abs(Y - y)) > t, "Unsupported wall axis or thickness.");
                int dx = x == X ? t / 2 : 0, dy = y == Y ? t / 2 : 0, baseZ = z + Mm(Param(w, BuiltInParameter.WALL_BASE_OFFSET));
                rows.Add(Make("wall", [Math.Min(x, X) - dx, Math.Min(y, Y) - dy, baseZ],
                    [Math.Max(x, X) + dx, Math.Max(y, Y) + dy, baseZ + Mm(Param(w, BuiltInParameter.WALL_USER_HEIGHT_PARAM))]));
            }
            else if (e is Floor floor)
            {
                var sketch = (Sketch)doc.GetElement(floor.SketchId);
                Check(sketch.Profile.Size == 1 && floor.GetSlabShapeEditor()?.IsEnabled != true && floor.FindInserts(true, true, true, true).Count == 0
                    && Mm(Param(floor, BuiltInParameter.FLOOR_HEIGHTABOVELEVEL_PARAM)) == 0, "Expected a flat slab without cuts or offsets.");
                var lines = sketch.Profile.get_Item(0).Cast<Curve>().ToArray();
                Check(lines.Length == 4 && lines.All(c => c is Line && (Math.Abs(((Line)c).Direction.X) == 1 || Math.Abs(((Line)c).Direction.Y) == 1)), "Slab must be rectangular.");
                var pts = lines.Select(l => l.GetEndPoint(0)).ToList();
                var top = HostObjectUtils.GetTopFaces(floor);
                Check(top.Count == 1 && floor.GetGeometryObjectFromReference(top[0]) is PlanarFace face && face.FaceNormal.Z > 0.999999999
                    && face.EdgeLoops.Size == 1 && Mm(face.Origin.Z) == z, "Expected one horizontal top face at level.");
                rows.Add(Make("slab", [Mm(pts.Min(p => p.X)), Mm(pts.Min(p => p.Y)), z - Thickness(floor.FloorType)],
                    [Mm(pts.Max(p => p.X)), Mm(pts.Max(p => p.Y)), z]));
            }
            else if (e is FamilyInstance f && f.Host is Wall parent && f.Location is LocationPoint lp)
            {
                var host = rows.SingleOrDefault(r => r.ExternalId == parent.UniqueId) ?? throw new InvalidOperationException("Select the host wall.");
                Check(f.Symbol.Family.FamilyPlacementType == FamilyPlacementType.OneLevelBasedHosted, "Unsupported family placement.");
                int axis = host.Axis, baseZ = z + Mm(Param(f, BuiltInParameter.INSTANCE_SILL_HEIGHT_PARAM));
                var min = host.Min.ToArray(); var max = host.Max.ToArray();
                min[axis] = Mm((axis == 0 ? lp.Point.X : lp.Point.Y) - Width(f.Symbol) / 2);
                max[axis] = min[axis] + Mm(Width(f.Symbol)); min[2] = baseZ; max[2] = baseZ + Mm(Height(f.Symbol));
                rows.Add(Make(CategoryOf(f.Symbol), min, max, host.Id));
            }
            else throw new InvalidOperationException("Unsupported selection or insert: " + e.UniqueId);
            types.Add(e.UniqueId, Info((ElementType)doc.GetElement(e.GetTypeId())));
        }
        var snapshot = new Snapshot(1, "Revit", Key(doc.ProjectInformation), "mm", rows.OrderBy(r => r.Id, StringComparer.Ordinal).ToArray());
        Validate(snapshot);
        return snapshot;
    }
}
