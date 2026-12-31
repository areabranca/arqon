// Included in the add-on namespace. No replacement or mutation of existing openings.
struct OpeningDefault {
    API_Element element{};
    API_ElementMemo memo{};
    API_SubElement marker{};
    ~OpeningDefault() {
        ACAPI_DisposeElemMemoHdls(&memo);
        ACAPI_DisposeElemMemoHdls(&marker.memo);
    }
    Json load(bool door) {
        element.header.type=door?API_DoorID:API_WindowID;
        marker.subType=APISubElement_MainMarker;
        require(ACAPI_Element_GetDefaultsExt(&element,&memo,1UL,&marker)==NoError,"Cannot read opening defaults.");
        const auto& base=element.window.openingBase;
        require(base.libInd>0,"Choose a library part instead of an empty opening.");
        API_LibPart part{};
        part.index=base.libInd;
        const auto status=ACAPI_LibraryPart_Get(&part);
        delete part.location;
        part.location=nullptr;
        require(status==NoError && !part.missingDef && part.isPlaceable && part.ownUnID[0] &&
            part.typeID==(door?APILib_DoorID:APILib_WindowID),"Choose a loaded door or window part.");
        const std::string name=GS::UniString(part.docu_UName).ToCStr(CC_UTF8).Get();
        return Json{{"uid",std::string(part.ownUnID)},{"name",name},{"reflected",base.reflected}};
    }
};
std::string openingProject() {
    API_ProjectInfo info{};
    require(ACAPI_ProjectOperation_Project(&info)==NoError && !info.teamwork && !info.untitled &&
        info.projectName!=nullptr,"Use a saved local Archicad project.");
    return info.projectName->ToCStr(CC_UTF8).Get();
}
// Bind to the exact saved local path. Never send the path in a sync proposal.
std::string openingDocument() {
    API_ProjectInfo info{};
    require(ACAPI_ProjectOperation_Project(&info)==NoError && !info.teamwork && !info.untitled &&
        info.projectPath!=nullptr,"Save the local PLN before synchronizing.");
    const std::string path=info.projectPath->ToCStr(CC_UTF8).Get();
    BYTE bytes[32]{};
    DWORD size=32;
    require(!path.empty() && path.size()<131072 &&
        CryptHashCertificate2(L"SHA256",0,nullptr,reinterpret_cast<const BYTE*>(path.data()),
            static_cast<DWORD>(path.size()),bytes,&size) && size==32,"Cannot identify the local document.");
    constexpr char digits[]="0123456789abcdef";
    std::string key;
    for(const auto b:bytes) {key+=digits[b>>4];key+=digits[b&15];}
    return key;
}
void saveOpeningJson(const std::filesystem::path& path,const Json& data,const char* failure) {
    const auto bytes=data.dump(2);
    HANDLE file=CreateFileW(path.c_str(),GENERIC_WRITE,0,nullptr,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,nullptr);
    DWORD written=0;
    const bool saved=file!=INVALID_HANDLE_VALUE && WriteFile(file,bytes.data(),static_cast<DWORD>(bytes.size()),&written,nullptr)
        && written==bytes.size();
    if(file!=INVALID_HANDLE_VALUE) CloseHandle(file);
    require(saved,failure);
}
void captureDefaults() {
    OpeningDefault door,window;
    const Json data={{"format","arqon.archicad.defaults.v1"},{"project",openingProject()},
        {"door",door.load(true)},{"window",window.load(false)}};
    const auto path=choose(true);
    if(!path.empty()) saveOpeningJson(path,data,"Cannot save defaults. Choose a new JSON path.");
}
void checkHosts(short floor,Story story,const OpeningPlan& plan,const Json& library) {
    short index=0;
    const auto active=activeStory(index);
    require(index==floor && active.level==story.level && active.height==story.height &&
        library.at("project")==openingProject(),"Project or storey changed.");
    const auto catalog=resolveCatalog(plan.walls,false);
    require(catalog.changes.empty(),"Missing wall attributes.");
    std::set<std::string> target;
    for(const auto& row:plan.rows) target.insert(row.host);
    for(const auto& host:plan.walls.walls) {
        if(!target.count(host.id)) continue;
        const auto& a=host.axis;
        API_Element e{};
        e.header.guid=APIGuidFromString(plan.guids.at(host.id).c_str());
        require(ACAPI_Element_Get(&e)==NoError && e.header.type==API_WallID && e.header.floorInd==floor,
            "Missing host or wrong storey.");
        const auto& w=e.wall;
        require(w.type==APIWtyp_Normal && w.profileType==APISect_Normal && w.angle==0 && w.flipped &&
            w.referenceLineLocation==APIWallRefLine_Center && w.relativeTopStory==0 && w.offset==0 &&
            w.modelElemStructureType==API_CompositeStructure && w.composite==catalog.composites.at(host.assembly) &&
            mm(w.begC.x)==a.x && mm(w.begC.y)==a.y && mm(w.endC.x)==a.endX && mm(w.endC.y)==a.endY &&
            mm(w.height)==a.height && mm(w.bottomOffset)==a.base && mm(w.thickness)==a.thickness &&
            !w.hasDoor && !w.hasWindow,"A host changed or already has openings.");
        for(auto type:{API_DoorID,API_WindowID}) {
            GS::Array<API_Guid> existing;
            require(ACAPI_Grouping_GetConnectedElements(e.header.guid,type,&existing)==NoError &&
                existing.IsEmpty(),"Host is occupied or inaccessible.");
        }
    }
    GS::Array<API_Guid> cuts;
    require(ACAPI_Element_GetElemList(API_OpeningID,&cuts)==NoError,"Cannot check host cuts.");
    std::set<std::string> hostGuids;
    for(const auto& id:target) hostGuids.insert(APIGuidToString(APIGuidFromString(plan.guids.at(id).c_str())).ToCStr().Get());
    for(const auto& cut:cuts) {
        GS::Array<API_Guid> owners;
        require(ACAPI_Grouping_GetConnectedElements(cut,API_WallID,&owners)==NoError,"Cannot check cut owners.");
        for(const auto& owner:owners)
            require(!hostGuids.count(APIGuidToString(owner).ToCStr().Get()),"Host has an independent opening.");
    }
    for(const auto* kind:{"door","window"}) {
        OpeningDefault current;
        require(current.load(std::string(kind)=="door")==library.at(kind),"Library defaults changed. Capture again.");
    }
}
GSErrCode placeOpening(const HostedOpening& row,const API_Guid& owner,const Json& library,API_Guid& guid,Json& binding) {
    OpeningDefault current;
    if(current.load(row.kind=="door")!=library.at(row.kind)) return APIERR_BADPARS;
    auto& e=current.element;
    auto& opening=e.window;
    auto& base=opening.openingBase;
    const auto part=base.libInd;
    const bool reflected=row.swing=="right"?!base.reflected:base.reflected;
    opening.owner=owner;
    opening.objLoc=row.centre();
    opening.lower=row.sill/1000.0;
    base.verticalLink.linkType=API_LinkSillToWallBottom;
    base.width=row.width/1000.0;
    base.height=row.height/1000.0;
    base.reflected=reflected;
    const auto err=ACAPI_Element_CreateExt(&e,&current.memo,1UL,&current.marker);
    if(err!=NoError) return err;
    guid=e.header.guid;
    API_Element actual{};
    actual.header.guid=guid;
    if(ACAPI_Element_Get(&actual)!=NoError || actual.header.type!=(row.kind=="door"?API_DoorID:API_WindowID))
        return APIERR_BADPARS;
    const auto& v=actual.window;
    const auto& b=v.openingBase;
    if(!(v.owner==owner) || b.libInd!=part || b.reflected!=reflected || b.verticalLink.linkType!=API_LinkSillToWallBottom ||
        mm(b.width)!=row.width || mm(b.height)!=row.height || mm(v.lower)!=row.sill ||
        std::abs(v.objLoc-row.centre())>1e-7) return APIERR_BADPARS;
    binding={{"oSide",b.oSide},{"refSide",b.refSide}};
    return NoError;
}
void importOpenings(short floor,Story story) {
    const auto path=choose(false);
    if(path.empty()) return;
    require(std::filesystem::file_size(path)<=4194304,"Opening plan exceeds 4 MiB.");
    std::ifstream input(path,std::ios::binary);
    auto data=Json::parse(input);
    const auto document=openingDocument();
    const auto plan=parseOpenings(data,story);
    const auto& library=data.at("library");
    checkHosts(floor,story,plan,library);
    const auto output=choose(true);
    if(output.empty()) return;
    require(!std::filesystem::exists(output),"Choose a NEW JSON file for the opening receipt.");
    const auto doors=std::count_if(plan.rows.begin(),plan.rows.end(),[](const auto& r){return r.kind=="door";});
    const auto message=openingProject()+" / "+data.at("receipt").at("floor").get<std::string>()+
        "\nCreate "+std::to_string(doors)+" doors ("+attrName(library.at("door").at("name"))+") and "+
        std::to_string(plan.rows.size()-static_cast<size_t>(doors))+" windows ("+attrName(library.at("window").at("name"))+
        ")?\nReview the plan first. Current library parameters control frames. Left uses the default hand, right mirrors it.";
    if(!confirmImport(message)) return;
    checkHosts(floor,story,plan,library);
    require(openingDocument()==document,"Active document changed.");
    std::vector<Json> bindings(plan.rows.size());
    std::vector<API_Guid> guids(plan.rows.size());
    const auto status=ACAPI_CallUndoableCommand("Arqon - doors and windows",[&]()->GSErrCode{
        for(size_t i=0;i<plan.rows.size();++i) {
            const auto& row=plan.rows[i];
            const auto err=placeOpening(row,APIGuidFromString(plan.guids.at(row.host).c_str()),library,guids[i],bindings[i]);
            if(err!=NoError) return err;
        }
        return NoError;
    });
    require(status==NoError,"Opening creation or readback failed. Inspect the host and library settings.");
    data["format"]="arqon.archicad.opening-receipt.v1";
    for(size_t i=0;i<guids.size();++i) {
        const auto& row=plan.rows[i];
        const std::string guid=APIGuidToString(guids[i]).ToCStr().Get();
        auto& item=data["openings"][i];
        item["binding"]=bindings[i];
        item["binding"]["document"]=document;
        item["binding"]["floorIndex"]=floor;
        item["guid"]=guid;
        item["hostGuid"]=plan.guids.at(row.host);
        ACAPI_WriteReport("Arqon %s -> %s",false,row.externalId.c_str(),guid.c_str());
    }
    saveOpeningJson(output,data,"Openings created. Receipt failed. Check GUIDs in report before continuing.");
}
