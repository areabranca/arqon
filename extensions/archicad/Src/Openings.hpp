#pragma once
#include "Assemblies.hpp"

namespace Arqon {
struct HostedOpening {
    std::string host,id,kind,externalId,swing;
    int offset,width,height,sill;
    double centre() const { return (offset+width/2.0)/1000.0; }
};
struct OpeningPlan {
    AssemblyPlan walls;
    std::map<std::string,std::string> guids;
    std::vector<HostedOpening> rows;
};
inline OpeningPlan parseOpenings(const Json& data,Story story) {
    require(data.size()==4 && data.at("format")=="arqon.archicad.openings.v1","Expected an opening plan.");
    const auto& library=data.at("library");
    require(library.at("format")=="arqon.archicad.defaults.v1","Capture Archicad defaults.");
    attrName(library.at("project"));
    auto receipt=data.at("receipt");
    require(receipt.at("format")=="arqon.archicad.receipt.v1","Expected a wall receipt.");
    receipt["format"]="arqon.archicad.assemblies.v1";
    OpeningPlan plan;
    static const std::regex guid("[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");
    std::set<std::string> used;
    for(auto& row:receipt.at("walls")) {
        auto key=row.at("guid").get<std::string>();
        std::transform(key.begin(),key.end(),key.begin(),[](unsigned char c){return static_cast<char>(std::tolower(c));});
        require(std::regex_match(key,guid) && key!="00000000-0000-0000-0000-000000000000" &&
            used.insert(key).second,"Invalid or duplicate wall GUID.");
        plan.guids.emplace(identifier(row.at("id")),key);
        row.erase("guid");
    }
    plan.walls=parseAssemblies(receipt,story);
    const auto& rows=data.at("openings");
    const auto& pending=receipt.at("deferredOpenings");
    require(rows.is_array() && !rows.empty() && rows.size()<=4096 && rows.size()==pending.size(),
        "Expected all deferred openings.");
    std::map<std::string,Wall> axes;
    for(const auto& wall:plan.walls.walls) axes.emplace(wall.id,wall.axis);
    std::set<std::string> ids,refs;
    static const std::regex token("[A-Za-z0-9_{}:.+-]{1,128}");
    for(const auto& row:rows) {
        const auto& original=pending.at(plan.rows.size());
        require(row.size()==10 && original.at("host")==row.at("host") && original.at("id")==row.at("id") &&
            original.at("kind")==row.at("kind"),"Unexpected host or opening.");
        HostedOpening o{identifier(row.at("host")),identifier(row.at("id")),identifier(row.at("kind")),
            row.at("externalId").get<std::string>(),identifier(row.at("swing")),number(row.at("offset")),
            number(row.at("width")),number(row.at("height")),number(row.at("sill"))};
        const auto& part=library.at(o.kind);
        attrName(part.at("uid"));
        attrName(part.at("name"));
        require(part.at("reflected").is_boolean() && ids.insert(o.id).second && refs.insert(o.externalId).second &&
            std::regex_match(o.externalId,token) && (o.swing=="default" ||
            (o.kind=="door" && (o.swing=="left" || o.swing=="right"))),"Invalid default, identity or swing.");
        const auto& w=axes.at(o.host);
        require(o.offset>=0 && o.width>0 && o.sill>=0 && o.height>0 && o.height<=w.height-o.sill &&
            o.offset+o.width<=std::hypot(w.endX-w.x,w.endY-w.y)+1e-6 &&
            (row.at("frame").is_null() || number(row.at("frame"))>=0),"Opening outside host.");
        for(const auto& prev:plan.rows) {
            require(prev.host!=o.host || prev.offset+prev.width<=o.offset || o.offset+o.width<=prev.offset ||
                prev.sill+prev.height<=o.sill || o.sill+o.height<=prev.sill,"Overlapping openings.");
        }
        plan.rows.push_back(o);
    }
    return plan;
}
}
