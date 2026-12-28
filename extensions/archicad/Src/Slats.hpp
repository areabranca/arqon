#pragma once
#include "Assemblies.hpp"
#include <array>
#include <cstdint>

namespace Arqon {
struct ScreenSpec {
    std::string id,externalId,surface;
    int x,y,base,run,across,slat,gap,height,count;
    bool alongX;
    // Rotation about the lower-left hotspot shifts the Y screen one depth to the left.
    int anchorX() const { return alongX?x:x+across; }
    double rotation() const { return alongX?0.0:std::acos(-1.0)*0.5; }
    std::array<double,6> values(int surfaceIndex) const {
        return {static_cast<double>(count),slat/1000.,gap/1000.,across/1000.,height/1000.,static_cast<double>(surfaceIndex)};
    }
};
inline std::vector<ScreenSpec> parseScreens(const Json& data,Story story) {
    require(data.size()==6 && data.at("format")=="arqon.archicad.slats.v1" &&
        number(data.at("height"))==story.height && number(data.at("elevation"))==story.level,
        "Expected a slat plan matching the active storey.");
    identifier(data.at("floor"));
    identifier(data.at("building"));
    const auto& rows=data.at("objects");
    require(rows.is_array() && !rows.empty() && rows.size()<=1024,"Expected 1-1024 slatted screens.");
    static const std::regex token("[A-Za-z0-9_{}:.+-]{1,180}");
    std::set<std::string> ids,refs;
    std::map<std::string,std::string> materials;
    std::vector<ScreenSpec> result;
    for(const auto& row:rows) {
        const auto& pos=row.at("origin");
        const auto axis=identifier(row.at("axis"));
        const auto material=row.at("material").is_null()?std::string{}:identifier(row.at("material"));
        ScreenSpec s{identifier(row.at("id")),row.at("externalId").get<std::string>(),attrName(row.at("surface")),
            number(pos.at(0)),number(pos.at(1)),number(row.at("base")),number(row.at("run")),
            number(row.at("across")),number(row.at("slat")),number(row.at("gap")),number(row.at("height")),
            number(row.at("count")),axis=="x"};
        require(row.size()==13 && pos.is_array() && pos.size()==2 && (axis=="x" || axis=="y") &&
            ids.insert(s.id).second && refs.insert(s.externalId).second && std::regex_match(s.externalId,token),
            "Invalid or duplicate slat identity.");
        require(materials.emplace(material,s.surface).first->second==s.surface,"Inconsistent surface mapping.");
        require(s.count>=1 && s.count<=256 && s.slat>0 && s.gap>=0 && s.across>0 &&
            s.base>=0 && s.height>0 && s.height<=story.height-s.base &&
            int64_t(s.count)*s.slat+int64_t(s.count-1)*s.gap==s.run &&
            s.x+(s.alongX?s.run:s.across)<=1000000000 && s.y+(s.alongX?s.across:s.run)<=1000000000,
            "Check count, whole-millimetre spacing, footprint and height.");
        result.push_back(s);
    }
    return result;
}
}
