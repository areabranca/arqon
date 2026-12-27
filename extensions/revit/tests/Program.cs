using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using Arqon.Revit;
using static Arqon.Revit.Profile;

var input = Read<Snapshot>(args[0]);
var rows = Validate(input);
Check(rows.Length == 4 && rows[0].Kind == "slab" && rows[1].Kind == "wall" && rows[2].Host == "South", "Bad order");
Check(Mm(Ft(-127)) == -127 && Mm(10) == 3048, "Foot conversion failed");
var opening = rows.Single(x => x.Kind == "door");
foreach (var bad in new[] {opening with {Host="Ghost"},opening with {Max=[1400,210,2100]},
        opening with {FloorHeight=3500},opening with {ExternalId=rows[0].ExternalId},
        opening with {Min=[500,0,50]},opening with {Kind="beam"}, opening with {Min=[0,0]} })
{
    try { Validate(input with { Elements = rows.Select(x => x == opening ? bad : x).ToArray() }); }
    catch (InvalidDataException) { continue; }
    throw new Exception("Invalid row accepted");
}
try { Validate(input with { Elements = [.. rows, opening with { Id = "Other", ExternalId = "Other" }] }); throw new Exception("Overlap"); }
catch (InvalidDataException) { }
try { JsonSerializer.Deserialize<Snapshot>("{\"version\":1,\"version\":2}", Options); throw new Exception("Ambiguous input"); }
catch (JsonException) { }
if (args.Length > 1) Save(args[1], input);
Console.WriteLine("Revit profile and negative tests passed.");
