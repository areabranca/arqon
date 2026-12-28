// Included in the add-on namespace. The active Object default is the user's selection.
struct ScreenParameter {
    const char* key;
    API_AddParID type;
    const char* label;
    double initial;
};
constexpr ScreenParameter screenFields[]={
    {"arq_count",APIParT_Integer,"Slat count",10},
    {"arq_width",APIParT_Length,"Slat width",0.05},
    {"arq_gap",APIParT_Length,"Clear gap",0.05},
    {"arq_depth",APIParT_Length,"Slat depth",0.1},
    {"arq_height",APIParT_Length,"Height",2.4},
    {"arq_surface",APIParT_Mater,"Surface",1}
};
struct ScreenPart {
    API_LibPart part{};
    ~ScreenPart(){delete part.location;}
};
struct ScreenDefinition {
    GSHandle section=nullptr;
    API_AddParType** params=nullptr;
    ~ScreenDefinition(){
        if(section) BMKillHandle(&section);
        if(params) ACAPI_DisposeAddParHdl(&params);
    }
};
GSErrCode addScreenText(GSType type,const char* text) {
    API_LibPartSection section{};
    section.sectType=type;
    GS::UniString content(text,CC_UTF8);
    return ACAPI_LibraryPart_AddSection(&section,nullptr,&content);
}
GSErrCode addScreenScripts(API_LibPart& part,ScreenDefinition& def) {
    double a=0.95,b=0.1;
    auto err=ACAPI_LibraryPart_GetSect_ParamDef(&part,def.params,&a,&b,nullptr,&def.section);
    if(err!=NoError) return err;
    API_LibPartDetails details{};
    details.object.autoHotspot=false;
    err=ACAPI_LibraryPart_SetDetails_ParamDef(&part,def.section,&details);
    if(err!=NoError) return err;
    API_LibPartSection section{};
    section.sectType=API_SectParamDef;
    err=ACAPI_LibraryPart_AddSection(&section,def.section,nullptr);
    if(err==NoError) err=addScreenText(API_SectVLScript,screenParameters);
    if(err==NoError) err=addScreenText(API_Sect2DScript,screenPlan);
    if(err==NoError) err=addScreenText(API_Sect3DScript,screenModel);
    return err;
}
GSErrCode createScreenPart() {
    ScreenPart holder;
    auto& p=holder.part;
    p.typeID=APILib_ObjectID;
    GS::ucscpy(p.docu_UName,GS::UniString(screenName).ToUStr());
    const auto found=ACAPI_LibraryPart_Search(&p,false);
    if(found!=APIERR_BADNAME && found!=APIERR_BADID) return APIERR_BADPARS;
    delete p.location;
    p=API_LibPart{};
    p.typeID=APILib_ObjectID;
    p.isPlaceable=true;
    GS::ucscpy(p.docu_UName,GS::UniString(screenName).ToUStr());
    const auto parent=BL::BuiltInLibraryMainGuidContainer::GetInstance().GetUnIDWithNullRevGuid(BL::BuiltInLibPartID::ModelElementLibPartID);
    CHCopyC(parent.ToUniString().ToCStr(),p.parentUnID);
    GS::Array<API_LibraryInfo> libraries;
    Int32 embedded=-1;
    if(ACAPI_LibraryManagement_GetLibraries(&libraries,&embedded)!=NoError || embedded<0 ||
        static_cast<UIndex>(embedded)>=libraries.GetSize()) return APIERR_BADPARS;
    p.location=new IO::Location(libraries[embedded].location);
    ScreenDefinition def;
    def.params=reinterpret_cast<API_AddParType**>(BMAllocateHandle(std::size(screenFields)*sizeof(API_AddParType),ALLOCATE_CLEAR,0));
    if(!def.params) return APIERR_MEMFULL;
    for(size_t i=0;i<std::size(screenFields);++i) {
        auto& param=(*def.params)[i];
        const auto& field=screenFields[i];
        param.typeID=field.type;
        CHTruncate(field.key,param.name,sizeof(param.name));
        GS::ucscpy(param.uDescname,GS::UniString(field.label).ToUStr());
        param.value.real=field.initial;
    }
    const auto opened=ACAPI_LibraryPart_Create(&p);
    if(opened!=NoError) return opened;
    // The DevKit requires Save to close a successful Create even on section failure.
    GSErrCode err=APIERR_BADPARS;
    try {err=addScreenScripts(p,def);} catch(...) {err=APIERR_BADPARS;}
    delete p.location;
    p.location=nullptr;
    const auto saved=ACAPI_LibraryPart_Save(&p);
    return err==NoError?saved:err;
}
void installScreen() {
    const auto project=openingProject();
    if(!confirmImport(project+"\nInstall Arqon Slats v1 in the embedded library? Undo cannot remove this library part.")) return;
    require(openingProject()==project,"Project changed.");
    require(ACAPI_CallCommand("Install Arqon Slats",createScreenPart)==NoError,
        "Cannot install. Check for an existing part or partial library entry and library permissions.");
    ACAPI_WriteReport("Select Arqon Slats v1 as the Object default before import.",true);
}
struct ScreenChoice {Int32 index; std::string uid;};
ScreenChoice screenChoice() {
    API_Element e{};
    e.header.type=API_ObjectID;
    require(ACAPI_Element_GetDefaults(&e,nullptr)==NoError,"Cannot read object defaults.");
    ScreenPart holder;
    auto& p=holder.part;
    p.index=e.object.libInd;
    require(p.index>0 && ACAPI_LibraryPart_Get(&p)==NoError && !p.missingDef && p.isPlaceable &&
        p.typeID==APILib_ObjectID && p.ownUnID[0] && GS::UniString(p.docu_UName)==GS::UniString(screenName),
        "Choose Arqon Slats v1 in Object defaults.");
    return {p.index,std::string(p.ownUnID)};
}
int screenSurface(const std::string& name) {
    API_Attribute a{};
    if(!lookup(a,API_MaterialID,name)) throw std::runtime_error("Missing surface: "+name);
    delete a.material.texture.fileLoc;
    return a.header.index.ToInt32_Deprecated();
}
bool screenValues(API_AddParType** params,const ScreenSpec& spec,int surface,bool write) {
    if(!params || !*params) return false;
    const auto n=BMhGetSize(reinterpret_cast<GSHandle>(params))/sizeof(API_AddParType);
    const auto values=spec.values(surface);
    for(size_t i=0;i<values.size();++i) {
        const auto& field=screenFields[i];
        bool found=false;
        for(size_t j=0;j<n;++j) {
            auto& param=(*params)[j];
            if(std::strcmp(param.name,field.key)!=0) continue;
            if(found || param.typeID!=field.type || param.typeMod!=0) return false;
            found=true;
            if(write) param.value.real=values[i];
            else if(!std::isfinite(param.value.real) || std::abs(param.value.real-values[i])>1e-7) return false;
        }
        if(!found) return false;
    }
    return true;
}
bool loadScreen(Int32 index,const ScreenSpec& spec,int surface,API_ElementMemo& memo) {
    double a=0,b=0;
    Int32 count=0;
    return ACAPI_LibraryPart_GetParams(index,&a,&b,&count,&memo.params)==NoError &&
        screenValues(memo.params,spec,surface,true);
}
GSErrCode placeScreen(short floor,Int32 index,const ScreenSpec& spec,int surface,API_Guid& guid) {
    SurfaceMemo storage;
    API_Element e{};
    e.header.type=API_ObjectID;
    if(ACAPI_Element_GetDefaults(&e,nullptr)!=NoError || e.object.libInd!=index ||
        !loadScreen(index,spec,surface,storage.value)) return APIERR_BADPARS;
    e.header.floorInd=floor;
    auto& o=e.object;
    o.reflected=false;
    o.useObjMaterials=true;
    o.useXYFixSize=false;
    o.fixPoint=0;
    o.offset.x=o.offset.y=0;
    o.pos.x=spec.anchorX()/1000.0;
    o.pos.y=spec.y/1000.0;
    o.level=spec.base/1000.0;
    o.angle=spec.rotation();
    o.xRatio=spec.run/1000.0;
    o.yRatio=spec.across/1000.0;
    const auto err=ACAPI_Element_Create(&e,&storage.value);
    if(err!=NoError) return err;
    guid=e.header.guid;
    SurfaceMemo check;
    API_Element actual{};
    actual.header.guid=guid;
    if(ACAPI_Element_Get(&actual)!=NoError || actual.header.type!=API_ObjectID || actual.header.floorInd!=floor ||
        ACAPI_Element_GetMemo(guid,&check.value,APIMemoMask_AddPars)!=NoError ||
        !screenValues(check.value.params,spec,surface,false)) return APIERR_BADPARS;
    const auto& v=actual.object;
    if(v.libInd!=index || v.reflected || !v.useObjMaterials || mm(v.level)!=spec.base ||
        mm(v.pos.x)!=spec.anchorX() || mm(v.pos.y)!=spec.y || std::abs(v.angle-spec.rotation())>1e-7 ||
        mm(v.xRatio)!=spec.run || mm(v.yRatio)!=spec.across) return APIERR_BADPARS;
    return NoError;
}
void importScreens(short floor,Story story) {
    const auto path=choose(false);
    if(path.empty()) return;
    require(std::filesystem::file_size(path)<=4194304,"Slat plan exceeds 4 MiB.");
    std::ifstream input(path,std::ios::binary);
    auto data=Json::parse(input);
    const auto screens=parseScreens(data,story);
    const auto project=openingProject();
    const auto part=screenChoice();
    std::map<std::string,int> surfaces;
    size_t pieces=0;
    for(const auto& s:screens) {
        if(!surfaces.count(s.surface)) surfaces.emplace(s.surface,screenSurface(s.surface));
        pieces+=s.count;
    }
    SurfaceMemo probe;
    require(loadScreen(part.index,screens.front(),surfaces.at(screens.front().surface),probe.value),
        "Incompatible Arqon Slats v1 parameters.");
    const auto output=choose(true);
    if(output.empty()) return;
    require(!std::filesystem::exists(output),"Choose a NEW JSON file for the receipt.");
    auto message=project+" / active storey "+std::to_string(floor)+"\nSource: "+identifier(data.at("building"))+
        " / "+identifier(data.at("floor"))+"\nArqon Slats v1 "+part.uid+"\n";
    for(const auto& entry:surfaces) message+="Surface: "+entry.first+"\n";
    if(!confirmImport(message+"Create "+std::to_string(screens.size())+" screens ("+std::to_string(pieces)+
        " slats)? Repeating creates duplicates.")) return;
    short index=0;
    const auto current=activeStory(index);
    const auto latest=screenChoice();
    require(index==floor && current.level==story.level && current.height==story.height &&
        project==openingProject() && latest.index==part.index && latest.uid==part.uid,"Project, library part or storey changed.");
    for(const auto& entry:surfaces) require(screenSurface(entry.first)==entry.second,"Surface changed.");
    std::vector<API_Guid> guids(screens.size());
    const auto status=ACAPI_CallUndoableCommand("Arqon - slat screens",[&]()->GSErrCode{
        for(size_t i=0;i<screens.size();++i) {
            const auto err=placeScreen(floor,part.index,screens[i],surfaces.at(screens[i].surface),guids[i]);
            if(err!=NoError) return err;
        }
        return NoError;
    });
    require(status==NoError,"Screen creation or parameter verification failed. Check Object defaults and edit rights.");
    data["format"]="arqon.archicad.slats-receipt.v1";
    data["project"]=project;
    data["libraryUid"]=part.uid;
    for(size_t i=0;i<screens.size();++i) {
        const std::string guid=APIGuidToString(guids[i]).ToCStr().Get();
        data["objects"][i]["guid"]=guid;
        ACAPI_WriteReport("Arqon %s -> %s",false,screens[i].externalId.c_str(),guid.c_str());
    }
    saveOpeningJson(output,data,"Screens created. Receipt failed. Check GUIDs in report before continuing.");
}
