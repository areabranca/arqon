#pragma once
#include "Walls.hpp"
#include <map>
#include <algorithm>
#include <cctype>

namespace Arqon {
struct MaterialSpec { std::string name, copyFrom; };
struct Skin { std::string material; int thickness; };
struct CompositeSpec {
    std::string name;
    int core, total;
    std::vector<Skin> layers;
};
struct Host { std::string id, assembly; Wall axis; };
struct AssemblyPlan {
    std::map<std::string,MaterialSpec> materials;
    std::map<std::string,CompositeSpec> composites;
    std::vector<Host> walls;
};
inline std::string identifier(const Json& value) {
    static const std::regex pattern("[A-Za-z][A-Za-z0-9_]{0,79}");
    auto s=value.get<std::string>();
    require(std::regex_match(s,pattern),"Invalid identifier.");
    return s;
}
inline std::string attrName(const Json& value) {
    auto s=value.get<std::string>();
    require(!s.empty() && s.size()<=480 && s.front()!=' ' && s.back()!=' ' &&
        std::none_of(s.begin(),s.end(),[](unsigned char c){return c<32;}),"Invalid attribute name.");
    return s;
}
inline AssemblyPlan parseAssemblies(const Json& data, Story story) {
    AssemblyPlan plan;
    require(data.size()==9 && data.at("format")=="arqon.archicad.assemblies.v1" &&
        number(data.at("elevation"))==story.level && number(data.at("height"))==story.height,
        "Expected an assembly plan matching the active storey.");
    identifier(data.at("building"));
    identifier(data.at("floor"));
    for(auto key:{"materials","assemblies","walls","deferredOpenings"})
        require(data.at(key).is_array(),"Expected an array.");
    for(auto key:{"materials","assemblies"}) {
        std::set<std::string> names;
        for(const auto& item:data.at(key)) {
            auto name=attrName(item.at("name"));
            std::transform(name.begin(),name.end(),name.begin(),[](unsigned char c){return static_cast<char>(std::tolower(c));});
            require(names.insert(name).second,"Ambiguous attribute mapping.");
        }
    }
    for(const auto& m:data.at("materials")) {
        MaterialSpec spec{attrName(m.at("name")),m.at("copyFrom")==""?"":attrName(m.at("copyFrom"))};
        require(m.size()==3 && plan.materials.emplace(identifier(m.at("id")),spec).second,"Invalid material.");
    }
    std::set<std::string> materials,composites,ids,refs;
    for(const auto& a:data.at("assemblies")) {
        CompositeSpec spec{attrName(a.at("name")),number(a.at("core")),0,{}};
        const auto& layers=a.at("layers");
        require(a.size()==4 && layers.is_array() && layers.size()<=48 && spec.core>=1 &&
            static_cast<size_t>(spec.core)<=layers.size(),"Invalid core layer.");
        for(const auto& l:layers) {
            Skin skin{identifier(l.at("material")),number(l.at("mm"))};
            require(l.size()==2 && skin.thickness>0 && skin.thickness<=1000000 &&
                plan.materials.count(skin.material),"Invalid skin or missing material.");
            materials.insert(skin.material);
            spec.total+=skin.thickness;
            spec.layers.push_back(skin);
        }
        require(plan.composites.emplace(identifier(a.at("id")),spec).second,"Duplicate composite.");
    }
    const auto& rows=data.at("walls");
    require(!rows.empty() && rows.size()<=4096,"Expected 1 to 4096 walls.");
    static const std::regex token("[A-Za-z0-9_{}:.+-]{1,128}");
    for(const auto& row:rows) {
        const auto id=identifier(row.at("id")), assembly=identifier(row.at("assembly"));
        const auto& a=row.at("from"); const auto& b=row.at("to");
        Wall w{row.at("externalId").get<std::string>(),number(a.at(0)),number(a.at(1)),number(b.at(0)),
            number(b.at(1)),number(row.at("base")),number(row.at("height")),number(row.at("thickness"))};
        require(row.size()==8 && a.size()==2 && b.size()==2 && std::regex_match(w.source,token) &&
            ids.insert(id).second && refs.insert(w.source).second && (w.x!=w.endX || w.y!=w.endY) &&
            w.base>=0 && w.height>0 && w.height<=story.height-w.base && plan.composites.count(assembly) &&
            plan.composites.at(assembly).total==w.thickness,"Invalid wall, identity or assembly thickness.");
        composites.insert(assembly);
        plan.walls.push_back({id,assembly,w});
    }
    require(materials.size()==plan.materials.size() && composites.size()==plan.composites.size(),"Unused attributes.");
    for(const auto& o:data.at("deferredOpenings"))
        require(o.size()==3 && ids.count(identifier(o.at("host"))) && !identifier(o.at("id")).empty() &&
            (o.at("kind")=="door" || o.at("kind")=="window"),"Invalid deferred opening.");
    return plan;
}
}
