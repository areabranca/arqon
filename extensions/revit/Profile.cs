using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace Arqon.Revit;

internal record Row(string ExternalId, string Id, string Kind, string Floor, int Elevation,
    int FloorHeight, int[] Min, int[] Max, string? Host = null)
{
    internal int W => Max[0] - Min[0];
    internal int D => Max[1] - Min[1];
    internal int H => Max[2] - Min[2];
    internal int Axis => W > D ? 0 : 1;
    internal int Mid(int n) => Min[n] + (Max[n] - Min[n]) / 2;
}
internal record TypeInfo(string Family, string Name, string[] Materials);
internal record Snapshot(int Version, string Application, string Building, string Unit, Row[] Elements);
internal static class Profile
{
    internal static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.General)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        RespectRequiredConstructorParameters = true,
        RespectNullableAnnotations = true,
        AllowDuplicateProperties = false,
        MaxDepth = 16
    };
    internal static void Check(bool ok, string message)
    {
        if (!ok) throw new InvalidDataException(message);
    }
    internal static T Read<T>(string path)
    {
        using var file = File.OpenRead(path);
        Check(file.Length <= 4194304, "File exceeds 4 MiB.");
        return JsonSerializer.Deserialize<T>(file, Options) ?? throw new InvalidDataException("Empty JSON.");
    }
    internal static void Save<T>(string path, T data)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(data, Options);
        Check(bytes.Length <= 4194304, "File exceeds 4 MiB.");
        using var file = new FileStream(path, FileMode.CreateNew);
        file.Write(bytes);
    }
    internal static int Mm(double feet)
    {
        double n = feet * 304.8;
        Check(double.IsFinite(n) && Math.Abs(n) <= 1e9 && Math.Abs(n - Math.Round(n)) < 0.001, "Expected whole millimetres.");
        return checked((int)Math.Round(n));
    }
    internal static double Ft(int mm) => mm / 304.8;
    static bool Name(string s) => Regex.IsMatch(s, @"\A[A-Za-z][A-Za-z0-9_]{0,79}\z");
    internal static Row[] Validate(Snapshot s)
    {
        Check(s.Version == 1 && s.Unit == "mm" && Name(s.Application) && Name(s.Building)
            && s.Elements.Length is > 0 and <= 4096, "Expected Bridge v1 in mm, 1–4096 elements.");
        var ids = new Dictionary<string, Row>();
        var keys = new HashSet<string>();
        var level = s.Elements.First();
        foreach (var e in s.Elements)
        {
            Check(Name(e.Id) && Name(e.Floor) && Regex.IsMatch(e.ExternalId, @"\A[A-Za-z0-9_{}:.+-]{1,128}\z")
                && ids.TryAdd(e.Id, e) && keys.Add(e.ExternalId), "Invalid or duplicate ID.");
            Check(e.Floor == level.Floor && e.Elevation == level.Elevation && e.FloorHeight == level.FloorHeight
                && Math.Abs((long)e.Elevation) <= 1000000000 && e.FloorHeight is > 0 and <= 1000000000,
                "Expected one consistent level.");
            Check(e.Min.Length == 3 && e.Max.Length == 3 && Enumerable.Range(0, 3).All(i =>
                e.Min[i] >= -1000000000 && e.Max[i] <= 1000000000 && e.Min[i] < e.Max[i]), "Invalid bounds: " + e.Id);
            Check(e.Kind is "slab" or "wall" or "door" or "window" &&
                ((e.Kind is "door" or "window") == (e.Host != null)), "Unsupported kind or host: " + e.Id);
            if (e.Kind == "slab") Check(e.Max[2] == e.Elevation, "Slab top must match level.");
            if (e.Kind == "wall") Check(e.W != e.D && Math.Min(e.W, e.D) % 2 == 0 && e.Min[2] >= e.Elevation
                && e.Max[2] <= e.Elevation + e.FloorHeight, "Invalid wall: " + e.Id);
        }
        Check(s.Elements.Count(x => x.Kind == "slab") <= 1, "Only one rectangular slab is supported.");
        var accepted = new List<Row>();
        foreach (var o in s.Elements.Where(x => x.Host != null))
        {
            if (!ids.TryGetValue(o.Host!, out var w) || w.Kind != "wall") throw new InvalidDataException("Missing wall: " + o.Id);
            int i = w.Axis, j = 1 - i;
            Check(o.Min[i] >= w.Min[i] && o.Max[i] <= w.Max[i] && o.Min[j] == w.Min[j] && o.Max[j] == w.Max[j]
                && o.Min[2] >= w.Min[2] && o.Max[2] <= w.Max[2] && (o.Kind != "door" || o.Min[2] == w.Min[2]),
                "Opening must span its host thickness and fit inside it: " + o.Id);
            Check(!accepted.Any(x => x.Host == o.Host && o.Min[i] < x.Max[i] && o.Max[i] > x.Min[i] && o.Min[2] < x.Max[2] && o.Max[2] > x.Min[2]),
                "Overlapping opening: " + o.Id);
            accepted.Add(o);
        }
        return s.Elements.OrderBy(x => x.Host != null).ToArray();
    }
}
