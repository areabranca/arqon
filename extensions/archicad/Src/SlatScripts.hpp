#pragma once
namespace Arqon {
// These scripts are compiled into the add-on. Exchange files only supply data.
inline constexpr char screenName[]="Arqon Slats v1";
inline constexpr char screenParameters[]=R"GDL(VALUES "arq_count" RANGE [1,256]
VALUES "arq_width" RANGE [0.001,]
VALUES "arq_gap" RANGE [0,]
VALUES "arq_depth" RANGE [0.001,]
VALUES "arq_height" RANGE [0.001,]
arq_run = arq_count * arq_width + (arq_count - 1) * arq_gap
PARAMETERS A = arq_run, B = arq_depth, ZZYZX = arq_height
LOCK "A", "B", "ZZYZX"
)GDL";
inline constexpr char screenPlan[]=R"GDL(HOTSPOT2 0, 0, 1
arq_run = arq_count * arq_width + (arq_count - 1) * arq_gap
HOTSPOT2 arq_run, 0, 2
HOTSPOT2 arq_run, arq_depth, 3
HOTSPOT2 0, arq_depth, 4
FOR arq_i = 1 TO arq_count
    arq_x = (arq_i - 1) * (arq_width + arq_gap)
    RECT2 arq_x, 0, arq_x + arq_width, arq_depth
NEXT arq_i
)GDL";
inline constexpr char screenModel[]=R"GDL(MATERIAL arq_surface
HOTSPOT 0, 0, 0, 1
FOR arq_i = 1 TO arq_count
    ADDX (arq_i - 1) * (arq_width + arq_gap)
    BLOCK arq_width, arq_depth, arq_height
    DEL 1
NEXT arq_i
)GDL";
}
