import { createEntity } from "@/lib/entityFactory";
import { dropFields } from "./normalizers";
// performance_metrics has no column on ai_recruiter_settings.
export const MatchingProfile = createEntity("ai_recruiter_settings", { beforeWrite: dropFields(["performance_metrics"]) });
