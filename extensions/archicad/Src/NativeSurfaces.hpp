// Included in the add-on namespace. All lengths in the plan are millimetres.
struct SurfaceMemo {
    API_ElementMemo value{};
    ~SurfaceMemo(){ ACAPI_DisposeElemMemoHdls(&value); }
};
void surfacePolygon(const Surface& item,API_Polygon& poly,API_ElementMemo& memo) {
    require(!memo.coords && !memo.pends && !memo.parcs,"Unexpected default polygon.");
    poly.nArcs=0;
    poly.nCoords=0;
    poly.nSubPolys=static_cast<Int32>(item.rings.size());
    for(const auto& ring:item.rings) poly.nCoords+=static_cast<Int32>(ring.size()+1);
    memo.coords=reinterpret_cast<API_Coord**>(BMAllocateHandle((poly.nCoords+1)*sizeof(API_Coord),ALLOCATE_CLEAR,0));
    memo.pends=reinterpret_cast<Int32**>(BMAllocateHandle((poly.nSubPolys+1)*sizeof(Int32),ALLOCATE_CLEAR,0));
    require(memo.coords && memo.pends,"Cannot allocate polygon.");
    Int32 n=0,r=0;
    for(const auto& ring:item.rings) {
        for(size_t j=0;j<=ring.size();++j) {
            const auto v=ring[j%ring.size()];
            auto& coord=(*memo.coords)[++n];
            coord.x=v.x/1000.0;
            coord.y=v.y/1000.0;
        }
        (*memo.pends)[++r]=n;
    }
}
bool matchesSurface(const Surface& item,const API_Guid& guid,const API_Polygon& poly) {
    SurfaceMemo readback;
    auto& memo=readback.value;
    if(poly.nArcs || poly.nSubPolys!=static_cast<Int32>(item.rings.size()) ||
        ACAPI_Element_GetMemo(guid,&memo,APIMemoMask_Polygon)!=NoError || !memo.coords || !memo.pends) return false;
    Int32 start=1;
    for(Int32 i=1;i<=poly.nSubPolys;++i) {
        const auto end=(*memo.pends)[i];
        const auto& ring=item.rings[i-1];
        if(end>poly.nCoords || end-start!=static_cast<Int32>(ring.size())) return false;
        // The host may rotate the starting vertex or reverse a contour.
        auto equal=[&](Int32 k,const Vertex2& v){
            const auto& p=(*memo.coords)[k];
            return mm(p.x)==v.x && mm(p.y)==v.y;
        };
        const auto n=ring.size();
        size_t first=0;
        while(first<n && !equal(start,ring[first])) ++first;
        if(first==n) return false;
        const auto step=equal(start+1,ring[(first+1)%n])?size_t(1):n-1;
        for(Int32 k=start;k<=end;++k) {
            if(!equal(k,ring[first])) return false;
            first=(first+step)%n;
        }
        start=end+1;
    }
    return start==poly.nCoords+1;
}
GSErrCode createSurface(const Surface& item,short floor,size_t ordinal,API_Guid& guid) {
    const auto type=item.kind=="slab"?API_SlabID:item.kind=="zone"?API_ZoneID:API_RoofID;
    SurfaceMemo storage;
    API_Element e{};
    auto& memo=storage.value;
    e.header.type=type;
    if(type==API_RoofID) e.roof.roofClass=API_PlaneRoofID;
    auto err=ACAPI_Element_GetDefaults(&e,type==API_ZoneID?&memo:nullptr);
    if(err!=NoError) return err;
    e.header.floorInd=floor;
    const auto name=item.id.substr(item.id.find('.')+1);
    const auto numberText="ARQ-"+std::to_string(ordinal);
    if(type==API_SlabID) {
        auto& slab=e.slab;
        if(slab.modelElemStructureType!=API_BasicStructure) return APIERR_BADPARS;
        slab.referencePlaneLocation=APISlabRefPlane_Top;
        slab.level=item.level/1000.0;
        slab.thickness=item.depth/1000.0;
        surfacePolygon(item,slab.poly,memo);
    } else if(type==API_ZoneID) {
        auto& z=e.zone;
        z.manual=true;
        z.relativeTopStory=0;
        z.roomBaseLev=z.roomFlThick=z.roomTopOffset=z.reducePercent=0;
        z.roomHeight=item.depth/1000.0;
        GS::ucsncpy(z.roomName,GS::UniString(name.c_str(),CC_UTF8).ToUStr(),sizeof(z.roomName)/sizeof(z.roomName[0]));
        GS::ucsncpy(z.roomNoStr,GS::UniString(numberText.c_str()).ToUStr(),sizeof(z.roomNoStr)/sizeof(z.roomNoStr[0]));
        const auto pos=item.label();
        z.pos.x=pos.first/1000.0; z.pos.y=pos.second/1000.0;
        surfacePolygon(item,z.poly,memo);
    } else {
        auto& base=e.roof.shellBase;
        if(base.modelElemStructureType!=API_BasicStructure || e.roof.roofClass!=API_PlaneRoofID) return APIERR_BADPARS;
        auto& plane=e.roof.u.planeRoof;
        plane.angle=item.angle();
        base.level=item.level/1000.0;
        base.thickness=item.depth*std::cos(plane.angle)/1000.0;
        base.edgeTrim.sideType=APIEdgeTrim_Vertical;
        const bool x=item.axis=="x";
        plane.posSign=x?item.rise<0:item.rise>=0;
        auto& line=plane.baseLine;
        line.c1.x=(x && item.rise<0?item.maxX:item.minX)/1000.0;
        line.c1.y=(!x && item.rise<0?item.maxY:item.minY)/1000.0;
        line.c2.x=x?line.c1.x:item.maxX/1000.0;
        line.c2.y=x?item.maxY/1000.0:line.c1.y;
        surfacePolygon(item,plane.poly,memo);
    }
    err=ACAPI_Element_Create(&e,&memo);
    if(err!=NoError) return err;
    guid=e.header.guid;
    API_Element actual{};
    actual.header.guid=guid;
    if(ACAPI_Element_Get(&actual)!=NoError || actual.header.type!=type || actual.header.floorInd!=floor)
        return APIERR_BADPARS;
    if(type==API_SlabID) {
        const auto& s=actual.slab;
        if(s.referencePlaneLocation!=APISlabRefPlane_Top || mm(s.level)!=item.level ||
            mm(s.thickness)!=item.depth || !matchesSurface(item,guid,s.poly)) return APIERR_BADPARS;
    } else if(type==API_ZoneID) {
        const auto& z=actual.zone;
        if(!z.manual || mm(z.roomHeight)!=item.depth || mm(z.roomBaseLev)!=0 ||
            GS::UniString(z.roomName)!=GS::UniString(name.c_str(),CC_UTF8) ||
            !matchesSurface(item,guid,z.poly)) return APIERR_BADPARS;
    } else {
        if(actual.roof.roofClass!=API_PlaneRoofID) return APIERR_BADPARS;
        const auto& base=actual.roof.shellBase;
        const auto& plane=actual.roof.u.planeRoof;
        if(mm(base.level)!=item.level || std::abs(plane.angle-item.angle())>1e-7 ||
            std::abs(base.thickness-item.depth*std::cos(item.angle())/1000.0)>1e-7 ||
            (item.rise && plane.posSign!=(item.axis=="x"?item.rise<0:item.rise>=0)) ||
            !matchesSurface(item,guid,plane.poly)) return APIERR_BADPARS;
    }
    return NoError;
}
void importSurfaces(short floor,Story story) {
    const auto path=choose(false);
    if(path.empty()) return;
    require(std::filesystem::file_size(path)<=4194304,"Surface plan exceeds 4 MiB.");
    std::ifstream input(path,std::ios::binary);
    auto data=Json::parse(input);
    const auto items=parseSurfaces(data,story);
    const auto project=openingProject();
    const auto output=choose(true);
    if(output.empty()) return;
    require(!std::filesystem::exists(output),"Choose a NEW JSON file for the receipt.");
    auto message=project+" / active storey "+std::to_string(floor)+"\nSource: "+
        identifier(data.at("building"))+" / "+identifier(data.at("floor"))+"\n";
    for(const auto* kind:{"slab","roof","zone"}) {
        size_t count=0;
        double area=0;
        for(const auto& item:items) if(item.kind==kind) {++count;area+=item.area2/2e6;}
        message+=std::string(kind)+": "+std::to_string(count)+" ("+std::to_string(area)+" projected m2)\n";
    }
    if(!confirmImport(message+"Create new elements using current defaults? Roof counts are planes. Repeating creates duplicates.")) return;
    short index=0;
    const auto current=activeStory(index);
    require(index==floor && current.level==story.level && current.height==story.height &&
        project==openingProject(),"Project or storey changed.");
    std::vector<API_Guid> guids(items.size());
    const auto status=ACAPI_CallUndoableCommand("Arqon - slabs, roofs and zones",[&]()->GSErrCode{
        for(size_t i=0;i<items.size();++i) {
            const auto err=createSurface(items[i],floor,i+1,guids[i]);
            if(err!=NoError) return err;
        }
        return NoError;
    });
    require(status==NoError,"Surface creation or verification failed. Check Basic slab and single-plane roof defaults, category and layer rights.");
    data["format"]="arqon.archicad.surface-receipt.v1";
    data["project"]=project;
    for(size_t i=0;i<items.size();++i) {
        const std::string guid=APIGuidToString(guids[i]).ToCStr().Get();
        data["elements"][i]["guid"]=guid;
        ACAPI_WriteReport("Arqon %s -> %s",false,items[i].id.c_str(),guid.c_str());
    }
    saveOpeningJson(output,data,"Surfaces created. Receipt failed. Check report for GUIDs before continuing.");
}
