import DesignTemplateEditorPage from "../editor";

export default function EditDesignTemplatePage({
  params,
}: {
  params: { id: string };
}) {
  return <DesignTemplateEditorPage templateId={params.id} />;
}
