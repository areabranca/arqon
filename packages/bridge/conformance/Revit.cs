// Standalone .NET fixture in feet. No Revit dependency.
using System;
using System.Text.Json;
var wall = new {
    id = "South", kind = "wall", floor = "Ground", externalId = "South-1",
    elevation = 0, floorHeight = 10, min = new[] {0, -5.0/12, 0}, max = new[] {20, 5.0/12, 100.0/12}
};
Console.WriteLine(JsonSerializer.Serialize(new {
    version = 1, application = "Revit", building = "Test", unit = "ft", elements = new[] {wall}
}));
