#include "APIEnvir.h"
#include "ACAPinc.h"
#include "BuiltInLibrary.hpp"
#include "GSUnID.hpp"
#include "CH.hpp"
#include "StringConversion.hpp"
#include "Slats.hpp"
#include "SlatScripts.hpp"
#include <cstring>
#include "RS.hpp"
#include <commdlg.h>
#include <wincrypt.h>
#include <filesystem>
#include <fstream>
#include "Openings.hpp"
#include "OpeningSync.hpp"
#include "Surfaces.hpp"
#include "ObjectState.hpp"

namespace {
using namespace Arqon;
constexpr short menuId = 32500;
std::filesystem::path choose(bool save) {
    wchar_t file[32768]{};
    OPENFILENAMEW dialog{};
    dialog.lStructSize=sizeof(dialog);
    dialog.hwndOwner=GetActiveWindow();
    dialog.lpstrFilter=L"Arqon Bridge (*.json)\0*.json\0";
    dialog.lpstrDefExt=L"json";
    dialog.lpstrFile=file;
    dialog.nMaxFile=32768;
    dialog.Flags=OFN_NOCHANGEDIR | OFN_PATHMUSTEXIST | (save?OFN_OVERWRITEPROMPT:OFN_FILEMUSTEXIST);
    if(!(save?GetSaveFileNameW(&dialog):GetOpenFileNameW(&dialog))) return {};
    return file;
}
Story activeStory(short& index) {
    API_StoryInfo info{};
    require(ACAPI_ProjectSetting_GetStorySettings(&info)==NoError && info.data,"Cannot read storeys.");
    index=info.actStory;
    const int i=index-info.firstStory;
    if(i<0 || index>info.lastStory) {
        BMKillHandle(reinterpret_cast<GSHandle*>(&info.data));
        throw std::runtime_error("Choose a floor plan.");
    }
    const double level=(*info.data)[i].level, top=(*info.data)[i+1].level;
    BMKillHandle(reinterpret_cast<GSHandle*>(&info.data));
    return {mm(level),mm(top-level)};
}
#include "NativeAssemblies.hpp"
#include "NativeOpenings.hpp"
#include "NativeSurfaces.hpp"
#include "NativeSlats.hpp"
void createWalls(short floor, Story story) {
    const auto path=choose(false);
    if(path.empty()) return;
    require(std::filesystem::file_size(path)<=4194304,"Snapshot exceeds 4 MiB.");
    std::ifstream file(path,std::ios::binary);
    const auto walls=parse(Json::parse(file),story);
    const std::wstring question=L"Create "+std::to_wstring(walls.size())+
        L" new basic walls on the active storey? Repeated imports create duplicates.";
    if(MessageBoxW(GetActiveWindow(),question.c_str(),L"Arqon",MB_YESNO|MB_DEFBUTTON2)!=IDYES) return;
    std::vector<API_Guid> created(walls.size());
    const auto status=ACAPI_CallUndoableCommand("Arqon - create walls",[&]() -> GSErrCode {
        size_t n=0;
        for(const auto& row:walls) {
            API_Element e{};
            e.header.type=API_WallID;
            GSErrCode err=ACAPI_Element_GetDefaults(&e,nullptr);
            if(err!=NoError) return err;
            e.header.floorInd=floor;
            auto& w=e.wall;
            if(w.modelElemStructureType!=API_BasicStructure) return APIERR_BADPARS;
            w.type=APIWtyp_Normal;
            w.profileType=APISect_Normal;
            w.referenceLineLocation=APIWallRefLine_Center;
            w.relativeTopStory=0;
            w.angle=w.offset=w.topOffset=w.logHeight=0;
            w.thickness=w.thickness1=row.thickness/1000.0;
            w.height=row.height/1000.0;
            w.bottomOffset=row.base/1000.0;
            w.begC.x=row.x/1000.0; w.begC.y=row.y/1000.0;
            w.endC.x=row.endX/1000.0; w.endC.y=row.endY/1000.0;
            err=ACAPI_Element_Create(&e,nullptr);
            if(err!=NoError) return err;
            created[n++]=e.header.guid;
        }
        return NoError;
    });
    require(status==NoError,"Creation failed. Check Basic Wall defaults and editable layers.");
    for(size_t i=0;i<created.size();++i)
        ACAPI_WriteReport("Arqon %s -> %s",false,walls[i].source.c_str(),APIGuidToString(created[i]).ToCStr().Get());
}
Json selectedWalls(short floor, Story story, unsigned limit, API_Guid* target=nullptr) {
    API_SelectionInfo info{};
    GS::Array<API_Neig> selection;
    auto err=ACAPI_Selection_Get(&info,&selection,false);
    BMKillHandle(reinterpret_cast<GSHandle*>(&info.marquee.coords));
    require(err==NoError && !selection.IsEmpty() && selection.GetSize()<=limit,"Unsupported wall selection size.");
    std::vector<Wall> walls;
    std::set<std::string> selected;
    for(const auto& item:selection) {
        API_Element e{};
        e.header.guid=item.guid;
        if(target) *target=item.guid;
        require(ACAPI_Element_Get(&e)==NoError && e.header.type==API_WallID && e.header.floorInd==floor,
                "Select only walls on the active storey.");
        const auto& w=e.wall;
        require(w.type==APIWtyp_Normal && w.profileType==APISect_Normal && w.modelElemStructureType==API_BasicStructure
            && w.referenceLineLocation==APIWallRefLine_Center && w.angle==0 && w.offset==0 && !w.hasDoor && !w.hasWindow
            && w.logHeight==0 && w.relativeTopStory==0,"Select straight, unlinked, centred basic walls without openings.");
        const std::string guid=APIGuidToString(item.guid).ToCStr().Get();
        selected.insert(guid);
        walls.push_back({guid,mm(w.begC.x),mm(w.begC.y),mm(w.endC.x),mm(w.endC.y),
                         mm(w.bottomOffset),mm(w.height),mm(w.thickness)});
    }
    GS::Array<API_Guid> cuts;
    require(ACAPI_Element_GetElemList(API_OpeningID,&cuts)==NoError,"Cannot check openings.");
    require(limit==4096 || cuts.GetSize()<=256,"Too many opening checks for a live query.");
    for(const auto& cut:cuts) {
        GS::Array<API_Guid> owners;
        require(ACAPI_Grouping_GetConnectedElements(cut,API_WallID,&owners)==NoError,"Cannot check opening hosts.");
        for(const auto& owner:owners)
            require(!selected.count(APIGuidToString(owner).ToCStr().Get()),"Selected wall has an opening.");
    }
    return snapshot(walls,story);
}
class ArqonCommand : public API_AddOnCommand {
public:
    GS::String GetNamespace() const override { return "Arqon"; }
    GS::Optional<GS::UniString> GetSchemaDefinitions() const override { return GS::NoValue; }
    GS::Optional<GS::UniString> GetInputParametersSchema() const override { return GS::NoValue; }
    GS::Optional<GS::UniString> GetResponseSchema() const override { return GS::NoValue; }
    bool IsProcessWindowVisible() const override { return false; }
    void OnResponseValidationFailed(const GS::ObjectState&) const override {}
};
// Only constants are read here. Model calls stay on the main thread.
class StatusCommand final : public ArqonCommand {
public:
    GS::String GetName() const override { return "Status"; }
    API_AddOnCommandExecutionPolicy GetExecutionPolicy() const override {
        return API_AddOnCommandExecutionPolicy::InstantExecutionOnParallelThread;
    }
    GS::ObjectState Execute(const GS::ObjectState&, GS::ProcessControl&) const override {
        return GS::ObjectState("release", GS::UniString(ARQON_RELEASE), "protocol", 1,
                               "archicad", 30, "maxWalls", 32);
    }
};
class SelectedWallsCommand final : public ArqonCommand {
public:
    GS::String GetName() const override { return "SelectedWalls"; }
    API_AddOnCommandExecutionPolicy GetExecutionPolicy() const override {
        return API_AddOnCommandExecutionPolicy::ScheduleForExecutionOnMainThread;
    }
    GS::ObjectState Execute(const GS::ObjectState&, GS::ProcessControl&) const override {
        try {
            short floor=0;
            const auto story=activeStory(floor);
            const auto data=selectedWalls(floor,story,32).dump();
            return GS::ObjectState("snapshot",GS::UniString(data.c_str()));
        } catch(const std::exception&) {
            return GS::ObjectState("error",GS::UniString("Unsupported wall selection"));
        }
    }
};
#include "NativeSync.hpp"
// Positional catalog keys avoid returning project or attribute names over the wire.
using PilotCatalog=std::vector<std::pair<API_AttributeIndex,int>>;
int pilotKey(const PilotCatalog& catalog, API_AttributeIndex index) {
    for(const auto& item:catalog) if(item.first==index) return item.second;
    return -1;
}
Json pilotGeometry(const GS::Array<API_Guid>& walls,const PilotCatalog& materials,const PilotCatalog& composites) {
    require(walls.GetSize()<=512,"Reconciliation pilot supports at most 512 walls.");
    Json rows=Json::array(),stacks=Json::object();
    for(const auto& guid:walls) {
        API_Element element{};
        element.header.guid=guid;
        require(ACAPI_Element_Get(&element)==NoError && element.header.type==API_WallID,"Cannot read wall.");
        const auto& w=element.wall;
        const int key=w.modelElemStructureType==API_CompositeStructure?pilotKey(composites,w.composite):-1;
        const auto slot=std::to_string(key);
        if(key>=0 && !stacks.contains(slot)) {
            API_Attribute attr{};
            attr.header.typeID=API_CompWallID;
            attr.header.index=w.composite;
            CompositeDefs holder;
            auto& d=holder.defs;
            require(ACAPI_Attribute_Get(&attr)==NoError && attr.compWall.nComps>0 && attr.compWall.nComps<=48 &&
                    ACAPI_Attribute_GetDefExt(API_CompWallID,w.composite,&d)==NoError && d.cwall_compItems,
                    "Cannot read composite layers.");
            Json layers=Json::array();
            for(int i=0;i<attr.compWall.nComps;++i) {
                const auto& skin=(*d.cwall_compItems)[i];
                layers.push_back({{"material",pilotKey(materials,skin.buildingMaterial)},
                    {"mm",1000.0*skin.fillThick},{"core",(skin.flagBits&APICWallComp_Core)!=0}});
            }
            stacks[slot]=layers;
        }
        const bool conventional=w.type==APIWtyp_Normal && w.profileType==APISect_Normal && w.angle==0 &&
            w.referenceLineLocation==APIWallRefLine_Center && w.relativeTopStory==0 && w.offset==0 &&
            w.flipped && !w.hasDoor && !w.hasWindow;
        rows.push_back({{"guid",std::string(APIGuidToString(guid).ToCStr().Get())},
            {"floor",element.header.floorInd},{"standard",conventional},{"assembly",key},
            {"from",{1000.0*w.begC.x,1000.0*w.begC.y}},{"to",{1000.0*w.endC.x,1000.0*w.endC.y}},
            {"base",1000.0*w.bottomOffset},{"height",1000.0*w.height},{"thickness",1000.0*w.thickness}});
    }
    return {{"rows",rows},{"stacks",stacks}};
}
// Validate the open copy on the main thread. Never open, save or switch projects.
class ProjectCheckCommand final : public ArqonCommand {
public:
    GS::String GetName() const override { return "ProjectCheck"; }
    API_AddOnCommandExecutionPolicy GetExecutionPolicy() const override {
        return API_AddOnCommandExecutionPolicy::ScheduleForExecutionOnMainThread;
    }
    GS::ObjectState Execute(const GS::ObjectState& args, GS::ProcessControl&) const override {
        try {
            GS::UniString text;
            require(args.Get("requirements",text) && text.GetLength()<=32768,"Invalid requirements.");
            const Json input=Json::parse(text.ToCStr(CC_UTF8).Get());
            const auto& surfaces=input.at("surfaces");
            const auto& kinds=input.at("kinds");
            require(surfaces.is_array() && !surfaces.empty() && surfaces.size()<=64 &&
                    kinds.is_array() && kinds.size()<=2,"Invalid requirements.");
            API_ProjectInfo info{};
            require(ACAPI_ProjectOperation_Project(&info)==NoError && !info.teamwork &&
                    !info.untitled && info.projectPath,"Save a local project first.");
            short floor=0;
            const auto story=activeStory(floor);
            GS::Array<API_Guid> walls;
            require(ACAPI_Element_GetElemList(API_WallID,&walls)==NoError,"Cannot check walls.");
            for(const auto& item:surfaces) {
                API_Attribute attr{};
                const auto name=item.get<std::string>();
                require(!name.empty() && name.find('\0')==std::string::npos &&
                        lookup(attr,API_MaterialID,name),"Missing surface.");
            }
            Json evidence=Json::object();
            if(input.contains("attributes")) {
                const auto& attrs=input.at("attributes");
                require(attrs.is_array() && attrs.size()<=128 && walls.GetSize()<=4096,"Pilot limit exceeded.");
                PilotCatalog materials,composites;
                Json present=Json::array();
                for(const auto& item:attrs) {
                    const auto name=item.at("name").get<std::string>();
                    const auto kind=item.at("kind").get<std::string>();
                    require((kind=="material" || kind=="composite") && !name.empty() &&
                            name.find('\0')==std::string::npos,"Invalid attribute.");
                    API_Attribute attr{};
                    const bool found=lookup(attr,kind=="material"?API_BuildingMaterialID:API_CompWallID,name);
                    if(found) (kind=="material"?materials:composites).emplace_back(attr.header.index,static_cast<int>(present.size()));
                    present.push_back(found);
                }
                Json ids=Json::array();
                for(const auto& wall:walls)
                    ids.push_back(std::string(APIGuidToString(wall).ToCStr().Get()));
                evidence={{"present",present},{"walls",ids}};
                if(input.value("reconcile",false)) evidence["geometry"]=pilotGeometry(walls,materials,composites);
            }
            Json library=Json::object();
            for(const auto& k:kinds) {
                const auto kind=k.get<std::string>();
                require(kind=="door" || kind=="window","Unexpected library type.");
                OpeningDefault part;
                library[kind]=part.load(kind=="door");
            }
            const Json result={{"release",ARQON_RELEASE},{"archicad",30},
                {"path",std::string(info.projectPath->ToCStr(CC_UTF8).Get())},
                {"floorIndex",floor},{"elevation",story.level},{"height",story.height},
                {"evidence",evidence},{"wallCount",walls.GetSize()},{"library",library},{"surfaces",surfaces}};
            return GS::ObjectState("snapshot",GS::UniString(result.dump().c_str(),CC_UTF8));
        } catch(const std::exception&) {
            return GS::ObjectState("error",GS::UniString("Project check failed"));
        }
    }
};
void reviewHeight(short floor,Story story) {
    const auto path=choose(false);
    if(path.empty()) return;
    require(std::filesystem::file_size(path)<=16384,"Proposal exceeds 16 KiB.");
    std::ifstream file(path,std::ios::binary);
    const auto proposal=Json::parse(file);
    API_Guid target{};
    const auto current=selectedWalls(floor,story,1,&target);
    const int height=validatedHeight(proposal,current,story);
    const auto old=parse(current,story).front().height;
    const auto question=std::wstring(L"Change the selected wall height from ")+std::to_wstring(old)+
        L" mm to "+std::to_wstring(height)+L" mm on the active storey?";
    if(MessageBoxW(GetActiveWindow(),question.c_str(),L"Arqon review",MB_YESNO|MB_DEFBUTTON2)!=IDYES)return;
    short now=0;
    const auto latest=activeStory(now);
    require(floor==now && selectedWalls(now,latest,1)==current,"Selection or geometry changed.");
    const auto status=ACAPI_CallUndoableCommand("Arqon - set wall height",[&]()->GSErrCode{
        API_Element element{},mask{};
        element.header.guid=target;
        auto err=ACAPI_Element_Get(&element);
        if(err!=NoError)return err;
        ACAPI_ELEMENT_MASK_CLEAR(mask);
        ACAPI_ELEMENT_MASK_SET(mask,API_WallType,height);
        element.wall.height=height/1000.0;
        return ACAPI_Element_Change(&element,&mask,nullptr,0,true);
    });
    require(status==NoError,"Height change failed. Check edit rights.");
}
void exportSelection(short floor, Story story) {
    const auto data=selectedWalls(floor,story,4096).dump(2);
    const auto path=choose(true);
    if(path.empty()) return;
    std::ofstream output;
    output.exceptions(std::ios::badbit|std::ios::failbit);
    output.open(path,std::ios::binary);
    output<<data<<'\n';
    output.close();
}
GSErrCode command(const API_MenuParams* p) {
    try {
        short floor=0;
        const auto story=activeStory(floor);
        if(p->menuItemRef.itemIndex==1) createWalls(floor,story);
        if(p->menuItemRef.itemIndex==2) exportSelection(floor,story);
        if(p->menuItemRef.itemIndex==3) reviewHeight(floor,story);
        if(p->menuItemRef.itemIndex==4) importAssemblies(floor,story);
        if(p->menuItemRef.itemIndex==5) captureDefaults();
        if(p->menuItemRef.itemIndex==6) importOpenings(floor,story);
        if(p->menuItemRef.itemIndex==7) importSurfaces(floor,story);
        if(p->menuItemRef.itemIndex==8) installScreen();
        if(p->menuItemRef.itemIndex==9) importScreens(floor,story);
        if(p->menuItemRef.itemIndex==10) reviewOpeningSync();
    } catch(const std::exception& ex) { ACAPI_WriteReport("Arqon: %s",true,ex.what()); }
    return NoError;
}
}
API_AddonType CheckEnvironment(API_EnvirParams* env) {
    RSGetIndString(&env->addOnInfo.name,32000,1,ACAPI_GetOwnResModule());
    RSGetIndString(&env->addOnInfo.description,32000,2,ACAPI_GetOwnResModule());
    return APIAddon_Preload;
}
GSErrCode RegisterInterface() { return ACAPI_MenuItem_RegisterMenu(menuId,0,MenuCode_Tools,MenuFlag_Default); }
GSErrCode Initialize() {
    const auto err=ACAPI_MenuItem_InstallMenuHandler(menuId,command);
    if(err!=NoError)return err;
    const auto project=ACAPI_AddOnAddOnCommunication_InstallAddOnCommandHandler(GS::NewOwned<ProjectCheckCommand>());
    if(project!=NoError) return project;
    const auto opening=ACAPI_AddOnAddOnCommunication_InstallAddOnCommandHandler(GS::NewOwned<SelectedOpeningCommand>());
    if(opening!=NoError) return opening;
    const auto walls=ACAPI_AddOnAddOnCommunication_InstallAddOnCommandHandler(GS::NewOwned<SelectedWallsCommand>());
    if(walls!=NoError) return walls;
    return ACAPI_AddOnAddOnCommunication_InstallAddOnCommandHandler(GS::NewOwned<StatusCommand>());
}
GSErrCode FreeData() { return NoError; }
