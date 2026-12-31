// Arqon.SelectedOpening is read-only. Only a local menu invocation may change an element.
Json openingValues(const API_WindowType& w) {
    const auto& b=w.openingBase;
    require(b.verticalLink.linkType==API_LinkSillToWallBottom,"Unsupported sill reference.");
    return {{"offset",mm(w.objLoc-b.width/2)},{"width",mm(b.width)},{"height",mm(b.height)},{"sill",mm(w.lower)}};
}
Json selectedOpening(API_Guid* target=nullptr) {
    short floor=0;
    const auto story=activeStory(floor);
    API_SelectionInfo info{};
    GS::Array<API_Neig> selection;
    const auto status=ACAPI_Selection_Get(&info,&selection,false);
    BMKillHandle(reinterpret_cast<GSHandle*>(&info.marquee.coords));
    require(status==NoError && selection.GetSize()==1,"Select one door or window.");
    API_Element e{},host{};
    e.header.guid=selection[0].guid;
    if(target) *target=e.header.guid;
    require(ACAPI_Element_Get(&e)==NoError && (e.header.type==API_DoorID || e.header.type==API_WindowID),
        "Select a native door or window.");
    host.header.guid=e.window.owner;
    require(ACAPI_Element_Get(&host)==NoError && host.header.type==API_WallID && host.header.floorInd==floor,
        "Expected an active-storey wall.");
    const auto& w=host.wall;
    require(w.modelElemStructureType==API_CompositeStructure && w.referenceLineLocation==APIWallRefLine_Center &&
        w.type==APIWtyp_Normal && w.profileType==APISect_Normal && w.angle==0 && w.flipped &&
        w.relativeTopStory==0 && w.offset==0,"Host is outside the opening pilot.");
    API_Attribute composite{};
    GS::UniString compositeName;
    composite.header.typeID=API_CompWallID;
    composite.header.index=w.composite;
    composite.header.uniStringNamePtr=&compositeName;
    require(ACAPI_Attribute_Get(&composite)==NoError,"Cannot identify wall composite.");
    const auto& base=e.window.openingBase;
    ScreenPart holder;
    auto& p=holder.part;
    p.index=base.libInd;
    require(p.index>0 && ACAPI_LibraryPart_Get(&p)==NoError && !p.missingDef && p.ownUnID[0],"Missing library part.");
    Json neighbors=Json::object();
    for(auto type:{API_DoorID,API_WindowID}) {
        GS::Array<API_Guid> existing;
        require(ACAPI_Grouping_GetConnectedElements(host.header.guid,type,&existing)==NoError && existing.GetSize()<=64,
            "Unsupported host population.");
        for(const auto& id:existing) {
            if(id==e.header.guid) continue;
            API_Element peer{};
            peer.header.guid=id;
            require(ACAPI_Element_Get(&peer)==NoError && peer.header.type==type,"Cannot check adjacent opening.");
            neighbors[APIGuidToString(id).ToCStr().Get()]=openingValues(peer.window);
        }
    }
    GS::Array<API_Guid> cuts;
    require(ACAPI_Element_GetElemList(API_OpeningID,&cuts)==NoError && cuts.GetSize()<=256,"Too many cuts for live review.");
    for(const auto& cut:cuts) {
        GS::Array<API_Guid> owners;
        require(ACAPI_Grouping_GetConnectedElements(cut,API_WallID,&owners)==NoError,"Cannot check cuts.");
        for(const auto& owner:owners) require(!(owner==host.header.guid),"Host has an independent cut.");
    }
    const Json axis={{"from",{mm(w.begC.x),mm(w.begC.y)}},{"to",{mm(w.endC.x),mm(w.endC.y)}},
        {"base",mm(w.bottomOffset)},{"height",mm(w.height)},{"thickness",mm(w.thickness)}};
    return {{"document",openingDocument()},{"release",ARQON_RELEASE},{"project",openingProject()},{"floorIndex",floor},{"elevation",story.level},
        {"storeyHeight",story.height},{"guid",std::string(APIGuidToString(e.header.guid).ToCStr().Get())},
        {"hostGuid",std::string(APIGuidToString(host.header.guid).ToCStr().Get())},{"wall",axis},
        {"kind",e.header.type==API_DoorID?"door":"window"},{"uid",std::string(p.ownUnID)},
        {"reflected",base.reflected},{"oSide",base.oSide},{"refSide",base.refSide},
        {"stamp",std::to_string(e.header.modiStamp)},{"hostStamp",std::to_string(host.header.modiStamp)},
        {"composite",std::string(compositeName.ToCStr(CC_UTF8).Get())},{"neighbors",neighbors},{"values",openingValues(e.window)}};
}
class SelectedOpeningCommand final : public ArqonCommand {
public:
    GS::String GetName() const override { return "SelectedOpening"; }
    API_AddOnCommandExecutionPolicy GetExecutionPolicy() const override {
        return API_AddOnCommandExecutionPolicy::ScheduleForExecutionOnMainThread;
    }
    GS::ObjectState Execute(const GS::ObjectState&,GS::ProcessControl&) const override {
        try {
            const auto text=selectedOpening().dump();
            return GS::ObjectState("snapshot",GS::UniString(text.c_str(),CC_UTF8));
        } catch(const std::exception&) {
            return GS::ObjectState("error",GS::UniString("Unsupported opening selection"));
        }
    }
};
void reviewOpeningSync() {
    const auto path=choose(false);
    if(path.empty()) return;
    require(std::filesystem::file_size(path)<=65536,"Proposal exceeds 64 KiB.");
    std::ifstream input(path,std::ios::binary);
    const auto proposal=Json::parse(input);
    API_Guid guid{};
    auto before=selectedOpening(&guid);
    const auto next=checkedSync(proposal,before);
    const auto old=syncSize(before.at("values"));
    auto message=openingProject()+" / "+before.at("kind").get<std::string>()+" "+before.at("guid").get<std::string>()+
        "\nHost "+before.at("hostGuid").get<std::string>()+"\nChange in place (mm)?\n";
    for(const auto* field:{"width","height","offset","sill"}) {
        const auto& value=proposal.at("after").at(field);
        if(before.at("values").at(field)!=value)
            message+=std::string(field)+": "+before.at("values").at(field).dump()+" -> "+value.dump()+"\n";
    }
    if(!confirmImport(message)) return;
    require(selectedOpening()==before,"Selection changed. Preview again.");
    const auto status=ACAPI_CallUndoableCommand("Arqon - synchronize opening",[&]()->GSErrCode{
        API_Element e{},mask{};
        e.header.guid=guid;
        if(ACAPI_Element_Get(&e)!=NoError || selectedOpening()!=before) return APIERR_BADPARS;
        ACAPI_ELEMENT_MASK_CLEAR(mask);
        if(old.width!=next.width) {
            ACAPI_ELEMENT_MASK_SET(mask,API_WindowType,openingBase.width);
            e.window.openingBase.width=next.width/1000.;
        }
        if(old.height!=next.height) {
            ACAPI_ELEMENT_MASK_SET(mask,API_WindowType,openingBase.height);
            e.window.openingBase.height=next.height/1000.;
        }
        if(old.centre()!=next.centre()) {
            ACAPI_ELEMENT_MASK_SET(mask,API_WindowType,objLoc);
            e.window.objLoc=next.centre();
        }
        if(old.sill!=next.sill) {
            ACAPI_ELEMENT_MASK_SET(mask,API_WindowType,lower);
            e.window.lower=next.sill/1000.;
        }
        const auto err=ACAPI_Element_Change(&e,&mask,nullptr,0,true);
        if(err!=NoError) return err;
        auto actual=selectedOpening();
        auto expected=before;
        expected["values"]=proposal.at("after");
        for(const auto* field:{"stamp","hostStamp"}) expected[field]=actual.at(field);
        return actual==expected?NoError:APIERR_BADPARS;
    });
    require(status==NoError,"Opening edit or readback failed. Refresh the selection before continuing.");
    ACAPI_WriteReport("Arqon: preview again before creating a checkpoint.",false);
}
