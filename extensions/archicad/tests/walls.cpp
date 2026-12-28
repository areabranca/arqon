#ifdef NDEBUG
#undef NDEBUG
#endif
#include "Assemblies.hpp"
#include <cassert>
#include <iostream>
using namespace Arqon;
int main() {
    Json input; std::cin >> input;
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
