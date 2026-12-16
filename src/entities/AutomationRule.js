import { createEntity } from "@/lib/entityFactory";
import { automationRuleWrite } from "./normalizers";
export const AutomationRule = createEntity("automation_rules", { beforeWrite: automationRuleWrite });
