import { createEntity } from "@/lib/entityFactory";
import { dropFields } from "./normalizers";
// usage_count / last_used are written by the suggestion widgets but have no columns.
export const Playbook = createEntity("playbooks", { beforeWrite: dropFields(["usage_count", "last_used"]) });
