import { createEntity } from "@/lib/entityFactory";
import { inboundEmailWrite } from "./normalizers";
export const InboundEmail = createEntity("inbound_emails", { beforeWrite: inboundEmailWrite });
