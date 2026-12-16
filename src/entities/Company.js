import { createEntity } from "@/lib/entityFactory";
import { companyWrite } from "./normalizers";
export const Company = createEntity("companies", { beforeWrite: companyWrite });
