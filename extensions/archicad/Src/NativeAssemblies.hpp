// Included in the add-on namespace. Attribute creation cannot be undone.
struct CompositeDefs {
    API_AttributeDefExt defs{};
    ~CompositeDefs() { ACAPI_DisposeAttrDefsHdlsExt(&defs); }
};
using Indices=std::map<std::string,API_AttributeIndex>;
bool lookup(API_Attribute& attr,API_AttrTypeID kind,const std::string& name) {
    GS::UniString label(name.c_str(),CC_UTF8);
    attr.header.typeID=kind;
    attr.header.uniStringNamePtr=&label;
    const auto err=ACAPI_Attribute_Get(&attr);
    attr.header.uniStringNamePtr=nullptr;
    if(err==APIERR_BADNAME) return false;
    require(err==NoError && label==GS::UniString(name.c_str(),CC_UTF8),"Lookup failed. Check exact attribute names.");
    return true;
}
void makeMaterial(const MaterialSpec& spec,const API_Attribute& source) {
    API_Attribute attr{};
    attr.buildingMaterial=source.buildingMaterial;
    attr.header=API_Attr_Head{};
    attr.header.typeID=API_BuildingMaterialID;
    attr.buildingMaterial.id=attr.buildingMaterial.manufacturer=attr.buildingMaterial.description=nullptr;
    GS::UniString label(spec.name.c_str(),CC_UTF8);
    attr.header.uniStringNamePtr=&label;
    require(ACAPI_Attribute_Create(&attr,nullptr)==NoError,"Could not create building material.");
}
void makeComposite(const CompositeSpec& spec,const Indices& materials) {
    CompositeDefs holder;
    auto& d=holder.defs;
    const auto n=static_cast<short>(spec.layers.size());
    d.cwall_compItems=reinterpret_cast<API_CWallComponent**>(BMAllocateHandle(n*sizeof(API_CWallComponent),ALLOCATE_CLEAR,0));
    d.cwall_compLItems=reinterpret_cast<API_CWallLineComponent**>(BMAllocateHandle((n+1)*sizeof(API_CWallLineComponent),ALLOCATE_CLEAR,0));
    require(d.cwall_compItems && d.cwall_compLItems,"Cannot allocate composite.");
    for(int i=0;i<=n;++i) {
        auto& line=(*d.cwall_compLItems)[i];
        line.ltypeInd=ACAPI_CreateAttributeIndex(1);
        line.linePen=1;
        if(i==n) break;
        auto& skin=(*d.cwall_compItems)[i];
        skin.buildingMaterial=materials.at(spec.layers[i].material);
        skin.framePen=1;
        skin.flagBits=i+1==spec.core?APICWallComp_Core:0;
        skin.fillThick=spec.layers[i].thickness/1000.0;
    }
    API_Attribute attr{};
    GS::UniString label(spec.name.c_str(),CC_UTF8);
    attr.header.typeID=API_CompWallID;
    attr.header.uniStringNamePtr=&label;
    attr.header.flags=APICWall_ForWall;
    attr.compWall.totalThick=spec.total/1000.0;
    attr.compWall.nComps=n;
    require(ACAPI_Attribute_CreateExt(&attr,&d)==NoError,"Cannot create composite.");
}
bool compatible(const API_Attribute& attr,const CompositeSpec& spec,const Indices& materials) {
    CompositeDefs holder;
    auto& d=holder.defs;
    if(!(attr.header.flags&APICWall_ForWall) || attr.compWall.nComps!=static_cast<short>(spec.layers.size()) ||
        mm(attr.compWall.totalThick)!=spec.total ||
        ACAPI_Attribute_GetDefExt(API_CompWallID,attr.header.index,&d)!=NoError || !d.cwall_compItems) return false;
    for(size_t i=0;i<spec.layers.size();++i) {
        const auto& skin=(*d.cwall_compItems)[i];
        const auto& layer=spec.layers[i];
        if(!materials.count(layer.material) || skin.buildingMaterial!=materials.at(layer.material) ||
            mm(skin.fillThick)!=layer.thickness ||
            ((skin.flagBits&APICWallComp_Core)!=0)!=(static_cast<int>(i)+1==spec.core)) return false;
    }
    return true;
}
struct Catalog { Indices composites; std::string changes; };
Catalog resolveCatalog(const AssemblyPlan& plan,bool create) {
    Catalog result;
    Indices materials;
    for(const auto& [id,spec]:plan.materials) {
        API_Attribute attr{};
        if(!lookup(attr,API_BuildingMaterialID,spec.name)) {
            API_Attribute source{};
            if(spec.copyFrom.empty() || !lookup(source,API_BuildingMaterialID,spec.copyFrom))
                throw std::runtime_error("Missing native material or template for "+id+": "+spec.name);
            result.changes+="Material: "+spec.name+" from "+spec.copyFrom+"\n";
            if(!create) continue;
            makeMaterial(spec,source);
            require(lookup(attr,API_BuildingMaterialID,spec.name),"Cannot verify material.");
        }
        materials.emplace(id,attr.header.index);
    }
    for(const auto& [id,spec]:plan.composites) {
        API_Attribute attr{};
        if(!lookup(attr,API_CompWallID,spec.name)) {
            result.changes+="Composite: "+spec.name+" ("+std::to_string(spec.total)+" mm)\n";
            if(!create) continue;
            makeComposite(spec,materials);
            require(lookup(attr,API_CompWallID,spec.name),"Cannot verify composite.");
        }
        if(!compatible(attr,spec,materials)) throw std::runtime_error("Incompatible composite: "+spec.name);
        result.composites.emplace(id,attr.header.index);
    }
    return result;
}
bool confirmImport(const std::string& message) {
    require(message.size()<1800,"Too many attributes for one review. Split the import.");
    const auto length=MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,message.c_str(),-1,nullptr,0);
    require(length>0,"Invalid message.");
    std::wstring display(length,L'\0');
    MultiByteToWideChar(CP_UTF8,0,message.c_str(),-1,display.data(),length);
    return MessageBoxW(GetActiveWindow(),display.c_str(),L"Arqon",MB_YESNO|MB_DEFBUTTON2)==IDYES;
}
GSErrCode placeComposite(short floor,const Wall& axis,API_AttributeIndex composite,API_Guid& guid) {
    API_Element e{};
    e.header.type=API_WallID;
    auto err=ACAPI_Element_GetDefaults(&e,nullptr);
    if(err!=NoError) return err;
    e.header.floorInd=floor;
    auto& w=e.wall;
    w.type=APIWtyp_Normal;
    w.profileType=APISect_Normal;
    w.modelElemStructureType=API_CompositeStructure;
    w.composite=composite;
    w.referenceLineLocation=APIWallRefLine_Center;
    w.flipped=true; // First skin on the right of the directed centre line.
    w.relativeTopStory=0;
    w.angle=w.offset=w.topOffset=w.logHeight=0;
    w.thickness=w.thickness1=axis.thickness/1000.0;
    w.height=axis.height/1000.0;
    w.bottomOffset=axis.base/1000.0;
    w.begC.x=axis.x/1000.0; w.begC.y=axis.y/1000.0;
    w.endC.x=axis.endX/1000.0; w.endC.y=axis.endY/1000.0;
    err=ACAPI_Element_Create(&e,nullptr);
    if(err!=NoError) return err;
    guid=e.header.guid;
    API_Element readback{};
    readback.header.guid=guid;
    err=ACAPI_Element_Get(&readback);
    if(err!=NoError) return err;
    const auto& v=readback.wall;
    if(readback.header.floorInd!=floor || v.modelElemStructureType!=API_CompositeStructure ||
        v.composite!=composite || !v.flipped || v.referenceLineLocation!=APIWallRefLine_Center ||
        mm(v.thickness)!=axis.thickness || mm(v.height)!=axis.height || mm(v.bottomOffset)!=axis.base ||
        mm(v.begC.x)!=axis.x || mm(v.begC.y)!=axis.y || mm(v.endC.x)!=axis.endX || mm(v.endC.y)!=axis.endY)
        return APIERR_BADPARS;
    return NoError;
}
void importAssemblies(short floor, Story story) {
    const auto path=choose(false);
    if(path.empty()) return;
    require(std::filesystem::file_size(path)<=4194304,"Plan exceeds 4 MiB.");
    std::ifstream input(path,std::ios::binary);
    auto data=Json::parse(input);
    const auto plan=parseAssemblies(data,story);
    const auto preview=resolveCatalog(plan,false);
    const auto receipt=choose(true);
    if(receipt.empty()) return;
    require(!std::filesystem::exists(receipt),"Choose a NEW JSON file for the GUID receipt.");
    const auto summary=data.at("building").get<std::string>()+" / "+data.at("floor").get<std::string>()+
        " -> active storey "+std::to_string(floor)+"\n";
    if(!preview.changes.empty()) {
        if(!confirmImport(summary+"Create these permanent attributes? Undo cannot remove them, even on failure.\n"+preview.changes)) return;
        const auto setup=ACAPI_CallCommand("Arqon attributes",[&]()->GSErrCode{
            if(resolveCatalog(plan,false).changes!=preview.changes) return APIERR_BADPARS;
            resolveCatalog(plan,true);
            return NoError;
        });
        require(setup==NoError,"Attribute setup failed. Inspect partial attributes before retrying.");
    }
    if(!confirmImport(summary+"Create "+std::to_string(plan.walls.size())+" solid composite walls?\nOmitted openings: "+
        std::to_string(data.at("deferredOpenings").size())+". Repeating creates duplicates. Undo removes walls only.")) return;
    short current=0;
    const auto latest=activeStory(current);
    require(current==floor && latest.level==story.level && latest.height==story.height,"Storey changed.");
    const auto catalog=resolveCatalog(plan,false);
    require(catalog.changes.empty(),"Attributes changed.");
    std::vector<API_Guid> guids(plan.walls.size());
    const auto status=ACAPI_CallUndoableCommand("Arqon - composite walls",[&]()->GSErrCode{
        for(size_t i=0;i<plan.walls.size();++i) {
            const auto& host=plan.walls[i];
            const auto err=placeComposite(floor,host.axis,catalog.composites.at(host.assembly),guids[i]);
            if(err!=NoError) return err;
        }
        return NoError;
    });
    require(status==NoError,"Creation or wall readback failed. Inspect attributes separately.");
    data["format"]="arqon.archicad.receipt.v1";
    for(size_t i=0;i<guids.size();++i) {
        const std::string guid=APIGuidToString(guids[i]).ToCStr().Get();
        data["walls"][i]["guid"]=guid;
        ACAPI_WriteReport("Arqon %s -> %s",false,plan.walls[i].axis.source.c_str(),guid.c_str());
    }
    const auto bytes=data.dump(2);
    HANDLE file=CreateFileW(receipt.c_str(),GENERIC_WRITE,0,nullptr,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,nullptr);
    DWORD written=0;
    const bool saved=file!=INVALID_HANDLE_VALUE && WriteFile(file,bytes.data(),static_cast<DWORD>(bytes.size()),&written,nullptr) && written==bytes.size();
    if(file!=INVALID_HANDLE_VALUE) CloseHandle(file);
    require(saved,"Walls created but receipt failed. Check report for GUIDs. Do not import again.");
}
