#pragma once
#include "Walls.hpp"
namespace Arqon {
struct SyncSize {
    int offset,width,height,sill;
    double centre() const { return (offset+width/2.0)/1000.; }
};
inline SyncSize syncSize(const Json& values) {
    require(values.size()==4,"Only four opening dimensions are allowed.");
    SyncSize v{number(values.at("offset")),number(values.at("width")),number(values.at("height")),number(values.at("sill"))};
    require(v.offset>=0 && v.width>0 && v.height>0 && v.sill>=0,"Invalid opening dimensions.");
    return v;
}
inline SyncSize checkedSync(const Json& proposal,const Json& current) {
    require(proposal.size()==3 && proposal.at("action")=="openingDimensions.v1" &&
        proposal.at("before")==current && proposal.at("after")!=current.at("values"),
        "Selection or model changed. Preview again.");
    const auto v=syncSize(proposal.at("after"));
    const auto& w=current.at("wall");
    const auto& a=w.at("from"); const auto& b=w.at("to");
    require(v.offset+v.width<=std::hypot(number(b.at(0))-number(a.at(0)),number(b.at(1))-number(a.at(1)))+1e-6 &&
        v.sill+v.height<=number(w.at("height")),"Opening outside host.");
    for(const auto& item:current.at("neighbors")) {
        const auto n=syncSize(item);
        require(v.offset+v.width<=n.offset || n.offset+n.width<=v.offset ||
            v.sill+v.height<=n.sill || n.sill+n.height<=v.sill,"Opening would overlap a neighbor.");
    }
    return v;
}
}
