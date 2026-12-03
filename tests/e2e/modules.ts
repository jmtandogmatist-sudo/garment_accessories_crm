import { runMaster } from "./b-master";
import { runOrders } from "./c-orders";
import { runInventory } from "./d-inventory";
import { runLab } from "./e-lab";
import { runFinance } from "./f-finance";
import { runPhase1 } from "./g-phase1";
import { runPhase2 } from "./h-phase2";

import { runOperational } from "./i-operational";

export const modules: [string, () => Promise<void>][] = [["b", runMaster], ["c", runOrders], ["d", runInventory], ["e", runLab], ["f", runFinance], ["g", runPhase1], ["h", runPhase2], ["i", runOperational]];
