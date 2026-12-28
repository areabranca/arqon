#pragma once
#include "Assemblies.hpp"
#include <cstdint>

namespace Arqon {
struct Vertex2 { int x,y; };
using Contour=std::vector<Vertex2>;
struct Surface {
    std::string kind,id,axis;
    int level,depth,rise;
    std::vector<Contour> rings;
    int64_t area2=0;
    int minX=0,minY=0,maxX=0,maxY=0;
    double angle() const {
        return std::atan2(std::abs(rise),axis=="x"?maxX-minX:maxY-minY);
    }
    // A horizontal section between vertex levels avoids vertex and edge ties.
    std::pair<double,double> label() const {
        const auto& r=rings.front();
        std::set<int> levels;
        for(auto p:r) levels.insert(p.y);
        double best=0;
        std::pair<double,double> result{};
        int low=minY;
        for(int high:levels) {
            if(high==low) continue;
            const double y=(high+low)*0.5;
            std::vector<double> hits;
            auto prev=r.back();
            for(auto p:r) {
                if((prev.y>y)!=(p.y>y)) hits.push_back(prev.x+(y-prev.y)*(p.x-prev.x)/(p.y-prev.y));
                prev=p;
            }
            std::sort(hits.begin(),hits.end());
            for(size_t i=1;i<hits.size();i+=2) {
                const double size=(hits[i]-hits[i-1])*(high-low);
                if(size>best) {
                    result={(hits[i]+hits[i-1])*0.5,y};
                    best=size;
                }
            }
            low=high;
        }
        require(best>0,"No interior zone label position.");
        return result;
    }
};
inline int64_t turn2(Vertex2 a,Vertex2 b,Vertex2 c) {
    return int64_t(b.x-a.x)*(c.y-a.y)-int64_t(b.y-a.y)*(c.x-a.x);
}
inline bool meet2(Vertex2 a,Vertex2 b,Vertex2 c,Vertex2 d) {
    auto overlap=[](int x,int y,int u,int v){
        return std::max(std::min(x,y),std::min(u,v))<=std::min(std::max(x,y),std::max(u,v));
    };
    auto straddle=[](int64_t x,int64_t y){return (x<=0 && y>=0)||(x>=0 && y<=0);};
    return overlap(a.x,b.x,c.x,d.x) && overlap(a.y,b.y,c.y,d.y) &&
        straddle(turn2(a,b,c),turn2(a,b,d)) && straddle(turn2(c,d,a),turn2(c,d,b));
}
inline bool inside2(Vertex2 p,const Contour& ring) {
    bool in=false;
    auto a=ring.back();
    for(auto b:ring) {
        if((a.y>p.y)!=(b.y>p.y) && (turn2(a,b,p)>0)==(b.y>a.y)) in=!in;
        a=b;
    }
    return in;
}
inline void appendRing(Surface& item,const Json& points) {
    require(points.is_array() && points.size()>=3 && points.size()<=1024,"Expected 3-1024 vertices.");
    Contour ring;
    for(const auto& p:points) {
        require(p.is_array() && p.size()==2,"Invalid point.");
        ring.push_back({number(p.at(0)),number(p.at(1))});
    }
    const size_t n=ring.size();
    int64_t area=0;
    for(size_t i=0;i<n;++i) {
        const auto a=ring[i], b=ring[(i+1)%n], c=ring[(i+2)%n];
        if(!i && item.rings.empty()) {
            item.minX=item.maxX=a.x;
            item.minY=item.maxY=a.y;
        }
        if(item.rings.empty()) {
            item.minX=std::min(item.minX,a.x); item.maxX=std::max(item.maxX,a.x);
            item.minY=std::min(item.minY,a.y); item.maxY=std::max(item.maxY,a.y);
            require(item.maxX-item.minX<=1000000 && item.maxY-item.minY<=1000000,"Footprint over 1 km.");
        } else require(a.x>item.minX && a.x<item.maxX && a.y>item.minY && a.y<item.maxY,"Void outside slab.");
        require(turn2(a,b,c)!=0 || int64_t(b.x-a.x)*(c.x-b.x)+int64_t(b.y-a.y)*(c.y-b.y)>0,
            "Repeated or folded edge.");
        area+=turn2(ring.front(),a,b);
        for(size_t j=i+2;j<n;++j)
            if(i || j!=n-1) require(!meet2(a,b,ring[j],ring[(j+1)%n]),"Self-intersection.");
        for(const auto& other:item.rings)
            for(size_t j=0;j<other.size();++j)
                require(!meet2(a,b,other[j],other[(j+1)%other.size()]),"Touching contours.");
    }
    for(size_t j=0;j<item.rings.size();++j)
        require(inside2(ring.front(),item.rings[j])==(j==0) && !inside2(item.rings[j].front(),ring),
            "External or nested void.");
    require(item.rings.empty()?area>0:area<0,"Wrong contour winding.");
    item.area2+=area;
    item.rings.push_back(std::move(ring));
}
inline std::vector<Surface> parseSurfaces(const Json& data,Story story) {
    const auto& rows=data.at("elements");
    require(data.size()==6 && data.at("format")=="arqon.archicad.surfaces.v1" &&
        number(data.at("height"))==story.height && number(data.at("elevation"))==story.level &&
        rows.is_array() && !rows.empty() && rows.size()<=4096,"Check the plan and active storey.");
    identifier(data.at("building"));
    const auto prefix=identifier(data.at("floor"))+".";
    static const std::regex key("[A-Za-z0-9_@.#]{1,180}"),token("[A-Za-z0-9_@{}:.+-]{1,180}");
    std::set<std::string> ids;
    std::vector<Surface> result;
    size_t vertices=0;
    for(const auto& row:rows) {
        Surface item{identifier(row.at("kind")),row.at("id").get<std::string>(),identifier(row.at("axis")),
            number(row.at("level")),number(row.at("depth")),number(row.at("rise")),{}};
        const auto& rings=row.at("rings");
        require(row.size()==9 && item.id.rfind(prefix,0)==0 && std::regex_match(item.id,key) &&
            std::regex_match(row.at("externalId").get<std::string>(),token) && ids.insert(item.id).second &&
            (item.axis=="x" || item.axis=="y") && item.depth>0 &&
            rings.is_array() && !rings.empty() && (item.kind=="slab" || rings.size()==1),"Invalid surface.");
        if(item.kind=="zone") {
            identifier(Json(item.id.substr(prefix.size())));
            require(item.level==0 && item.rise==0 && item.depth==story.height,"Wrong zone height.");
        } else if(item.kind=="slab") {
            require((item.level==0 || item.level==-60) && item.rise==0,"Invalid slab level.");
        } else require(item.kind=="roof","Unsupported surface.");
        size_t local=0;
        for(const auto& points:rings) {
            vertices+=points.size();local+=points.size();
            require(vertices<=32768 && local<=2048,"Too many vertices.");
            appendRing(item,points);
        }
        require(item.area2>0 && row.at("area2").is_number_integer() && row.at("area2")==item.area2,
            "Projected area mismatch.");
        result.push_back(std::move(item));
    }
    return result;
}
}
