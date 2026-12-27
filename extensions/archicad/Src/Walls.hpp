#pragma once
#include <json.hpp>
#include <utility>
#include <cmath>
#include <regex>
#include <set>
#include <stdexcept>
#include <string>
#include <vector>

namespace Arqon {
using Json = nlohmann::json;
struct Story { int level, height; };
struct Wall {
    std::string source;
    int x, y, endX, endY, base, height, thickness;
};

inline void require(bool ok, const char* message) {
    if (!ok) throw std::runtime_error(message);
}
inline int mm(double metres) {
    const double n = metres * 1000;
    require(std::isfinite(n) && std::abs(n) <= 1e9 && std::abs(n-std::round(n)) < 1e-6,
            "Expected whole millimetres in range.");
    return static_cast<int>(std::round(n));
}
inline int number(const Json& value) {
    require(value.is_number_integer() && std::abs(value.get<double>()) <= 1e9, "Invalid millimetre value.");
    return value.get<int>();
}
inline std::vector<Wall> parse(const Json& s, Story story) {
    static const std::regex id("[A-Za-z][A-Za-z0-9_]{0,79}"), token("[A-Za-z0-9_{}:.+-]{1,128}");
    const auto& rows = s.at("elements");
    require(s.size()==5 && s.at("version")==1 && s.at("unit")=="mm" &&
            std::regex_match(s.at("application").get<std::string>(), id) &&
            std::regex_match(s.at("building").get<std::string>(), id) &&
            rows.is_array() && !rows.empty() && rows.size()<=4096, "Expected Bridge v1 walls in mm.");
    std::set<std::string> ids, external;
    std::vector<Wall> result;
    for (const auto& e : rows) {
        const auto key=e.at("id").get<std::string>(), ref=e.at("externalId").get<std::string>();
        require(e.size()==8 && e.at("kind")=="wall" && std::regex_match(key,id) && std::regex_match(ref,token)
            && ids.insert(key).second && external.insert(ref).second, "Invalid or duplicate wall.");
        require(std::regex_match(e.at("floor").get<std::string>(),id) && e.at("floor")==rows.at(0).at("floor")
            && number(e.at("elevation"))==story.level && number(e.at("floorHeight"))==story.height,
            "Floor does not match the active storey.");
        const auto& a=e.at("min"); const auto& b=e.at("max");
        require(a.is_array() && b.is_array() && a.size()==3 && b.size()==3,"Invalid bounds.");
        int x=number(a.at(0)), y=number(a.at(1)), z=number(a.at(2));
        int X=number(b.at(0)), Y=number(b.at(1)), Z=number(b.at(2));
        int w=X-x, d=Y-y, t=w<d?w:d;
        require(t>0 && w!=d && t%2==0 && z>=story.level && Z>z && Z-story.level<=story.height,
                "Invalid wall extents or thickness.");
        if(w>d) Y=y=y+t/2; else X=x=x+t/2;
        result.push_back({ref,x,y,X,Y,z-story.level,Z-z,t});
    }
    return result;
}
inline Json snapshot(const std::vector<Wall>& walls, Story story) {
    Json rows=Json::array();
    for(auto w:walls) {
        require((w.x==w.endX)!=(w.y==w.endY) && w.thickness>0 && w.thickness%2==0
            && std::abs(w.x-w.endX)+std::abs(w.y-w.endY)>w.thickness
            && w.base>=0 && w.height>0 && w.height<=story.height-w.base, "Unsupported wall geometry.");
        if (w.x>w.endX) std::swap(w.x,w.endX);
        if (w.y>w.endY) std::swap(w.y,w.endY);
        int dx=w.x==w.endX?w.thickness/2:0, dy=w.y==w.endY?w.thickness/2:0;
        const int z=story.level+w.base;
        const auto key="W"+std::regex_replace(w.source,std::regex("[^a-zA-Z0-9_]"),"_");
        rows.push_back({{"externalId",w.source},{"id",key},{"kind","wall"},{"floor","Active"},
            {"elevation",story.level},{"floorHeight",story.height},
            {"min",{w.x-dx,w.y-dy,z}},{"max",{w.endX+dx,w.endY+dy,z+w.height}}});
    }
    Json s={{"application","Archicad"},{"building","Selection"},{"version",1},{"unit","mm"},{"elements",rows}};
    parse(s,story);
    return s;
}
inline int validatedHeight(const Json& proposal,const Json& current,Story story) {
    require(proposal.is_object() && proposal.size()==3 && proposal.at("action")=="wallHeight.v1"
        && proposal.at("before")==current,"Stale or invalid wall proposal.");
    const auto walls=parse(current,story);
    const int h=number(proposal.at("heightMm"));
    require(walls.size()==1 && h>0 && h<=story.height-walls.front().base &&
        h!=walls.front().height,"Expected one wall and a different height within the storey.");
    return h;
}
}
