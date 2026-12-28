#ifdef NDEBUG
#undef NDEBUG
#endif
#include "Openings.hpp"
#include "Surfaces.hpp"
#include <cassert>
#include <iostream>
using namespace Arqon;
int main() {
    Json input; std::cin >> input;
    if(input.value("format","")=="arqon.archicad.surfaces.v1") {
        const auto items=parseSurfaces(input,{0,3000});
        assert(items.size()==7 && items.front().area2==88000000 && items.front().rings.size()==2);
        assert(items[1].area2+items[2].area2==42000000);
        const auto label=items[1].label();
        assert(label.first<1000 || label.second<1000);
        int64_t roofArea=0;
        for(const auto& item:items) if(item.kind=="roof") {
            assert(std::abs(item.angle()-std::atan2(2.,3.))<1e-8);
            roofArea+=item.area2;
        }
        assert(roofArea==96000000);
        auto reject=[](const Json& bad){
            try {parseSurfaces(bad,{0,3000});} catch(const std::exception&) {return;}
            assert(false);
        };
        for(auto path:{"/elements/0/depth","/elements/0/area2","/elements/1/depth","/elements/3/axis"}) {
            Json bad=input;bad[Json::json_pointer(path)]=0;reject(bad);
        }
        Json bad=input;
        bad["elements"][0]["rings"][1][0]={9000,5000};reject(bad);
        bad=input;bad["elements"][0]["rings"][0]={{0,0},{8000,6000},{8000,0},{0,6000}};reject(bad);
        bad=input;bad["elevation"]=100;reject(bad);
        return 0;
    }
    if(input.value("format","")=="arqon.archicad.openings.v1") {
        const auto plan=parseOpenings(input,{0,3000});
        assert(plan.guids.size()==35 && plan.rows.size()==26 && plan.rows.front().centre()==1.5);
        assert(plan.rows.front().sill==800 && plan.rows.back().swing=="left");
        auto reject=[](const Json& bad){
            try {parseOpenings(bad,{0,3000});} catch(const std::exception&) {return;}
            assert(false);
        };
        for(auto path:{"/openings/0/width","/openings/0/host","/receipt/walls/0/guid","/library/window/uid"}) {
            Json bad=input; bad[Json::json_pointer(path)]=0; reject(bad);
        }
        Json clash=input;
        clash["openings"][1]["host"]=clash["receipt"]["deferredOpenings"][1]["host"]="W0";
        reject(clash);
        Json bad=input; bad["openings"][0]["offset"]=7800; reject(bad);
        bad=input; bad["openings"][0]["sill"]=1700; reject(bad);
        bad=input; bad["openings"][0]["width"]=901;
        assert(std::abs(parseOpenings(bad,{0,3000}).rows.front().centre()-1.4505)<1e-9);
        return 0;
    }
    if(input.contains("format")) {
        const auto plan=parseAssemblies(input,{0,3000});
        assert(plan.walls.size()==5 && plan.walls[2].axis.x==8000 && plan.walls[2].axis.endX==0);
        const auto& shell=plan.composites.at("Envelope");
        assert(shell.total==250 && shell.core==3 && shell.layers[1].material=="Cork");
        for(auto path:{"/walls/0/thickness","/walls/0/assembly","/assemblies/0/layers/1/material","/assemblies/0/core","/height","/assemblies/0/layers/1/mm"}) {
            Json bad=input; bad[Json::json_pointer(path)]=0;
            try {parseAssemblies(bad,{0,3000});return 1;} catch(const std::exception&) {}
        }
        Json duplicate=input; duplicate["walls"][1]=input.at("walls").at(0);
        try {parseAssemblies(duplicate,{0,3000});return 1;} catch(const std::exception&) {}
        return 0;
    }
    Story story{0,3000};
    auto walls=parse(input,story);
    assert(walls.size()==2 && walls[0].x==6000 && walls[0].endY==4000 && walls[1].y==0);
    std::swap(walls[1].x,walls[1].endX);
    auto output=snapshot(walls,story);
    for(int i=0;i<2;++i) for(auto key:{"min","max","externalId"})
        assert(output["elements"][i][key]==input["elements"][i][key]);
    for(auto key:{"kind","floor","externalId","max","floorHeight","min"}) {
        Json bad=input;
        auto& e=bad["elements"][0];
        e[key]="Bad";
        if(std::string(key)=="externalId") e[key]=bad["elements"][1][key];
        try {parse(bad,story);return 1;} catch(const std::exception&) {}
    }
    try {parse(input,{3000,3000});return 1;}catch(const std::exception&){}
    auto one=snapshot({walls.front()},story);
    Json proposal={{"action","wallHeight.v1"},{"before",one},{"heightMm",2700}};
    assert(validatedHeight(proposal,one,story)==2700);
    for(const auto& value: {Json(-1),Json(3001),Json(2800),Json(2400.5)}) {
        auto invalid=proposal; invalid["heightMm"]=value;
        try {validatedHeight(invalid,one,story);return 1;} catch(const std::exception&){}
    }
    try {validatedHeight(proposal,output,story);return 1;} catch(const std::exception&){}
    std::cout << output.dump(2);
}
