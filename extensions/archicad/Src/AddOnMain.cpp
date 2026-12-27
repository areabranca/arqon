#include "APIEnvir.h"
#include "ACAPinc.h"
#include "RS.hpp"
#include <commdlg.h>
#include <filesystem>
#include <fstream>
#include "Walls.hpp"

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
void exportSelection(short floor, Story story) {
    API_SelectionInfo info{};
    GS::Array<API_Neig> selection;
    auto err=ACAPI_Selection_Get(&info,&selection,false);
    BMKillHandle(reinterpret_cast<GSHandle*>(&info.marquee.coords));
    require(err==NoError && !selection.IsEmpty() && selection.GetSize()<=4096,"Select 1 to 4096 walls.");
    std::vector<Wall> walls;
    std::set<std::string> selected;
    for(const auto& item:selection) {
        API_Element e{};
        e.header.guid=item.guid;
        require(ACAPI_Element_Get(&e)==NoError && e.header.type==API_WallID && e.header.floorInd==floor,
                "Select only walls on the active storey.");
        const auto& w=e.wall;
        require(w.type==APIWtyp_Normal && w.profileType==APISect_Normal && w.modelElemStructureType==API_BasicStructure
            && w.referenceLineLocation==APIWallRefLine_Center && w.angle==0 && !w.hasDoor && !w.hasWindow
            && w.logHeight==0 && w.relativeTopStory==0,"Select straight, unlinked, centred basic walls without openings.");
        const std::string guid=APIGuidToString(item.guid).ToCStr().Get();
        selected.insert(guid);
        walls.push_back({guid,mm(w.begC.x),mm(w.begC.y),mm(w.endC.x),mm(w.endC.y),
                         mm(w.bottomOffset),mm(w.height),mm(w.thickness)});
    }
    GS::Array<API_Guid> cuts;
    require(ACAPI_Element_GetElemList(API_OpeningID,&cuts)==NoError,"Cannot check openings.");
    for(const auto& cut:cuts) {
        GS::Array<API_Guid> owners;
        require(ACAPI_Grouping_GetConnectedElements(cut,API_WallID,&owners)==NoError,"Cannot check opening hosts.");
        for(const auto& owner:owners)
            require(!selected.count(APIGuidToString(owner).ToCStr().Get()),"Selected wall has an opening.");
    }
    const auto data=snapshot(walls,story).dump(2);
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
    } catch(const std::exception& ex) { ACAPI_WriteReport("Arqon: %s",true,ex.what()); }
    return NoError;
}
}
API_AddonType CheckEnvironment(API_EnvirParams* env) {
    RSGetIndString(&env->addOnInfo.name,32000,1,ACAPI_GetOwnResModule());
    RSGetIndString(&env->addOnInfo.description,32000,2,ACAPI_GetOwnResModule());
    return APIAddon_Normal;
}
GSErrCode RegisterInterface() { return ACAPI_MenuItem_RegisterMenu(menuId,0,MenuCode_Tools,MenuFlag_Default); }
GSErrCode Initialize() { return ACAPI_MenuItem_InstallMenuHandler(menuId,command); }
GSErrCode FreeData() { return NoError; }
