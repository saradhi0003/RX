import { createEntity } from "@/lib/entityFactory";
import { formSubmissionWrite } from "./normalizers";
export const FormSubmission = createEntity("form_submissions", { beforeWrite: formSubmissionWrite });
