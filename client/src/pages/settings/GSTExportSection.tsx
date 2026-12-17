import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";

export default function GSTExportSection() {
  return (
    <div className="space-y-6">
      <div>
        <h2 id="settings-section-title" className="ui-section-title">
          GST / Export
        </h2>
        <p className="mt-1 text-support text-muted">
          GST e-invoicing applicability and export tax configuration.
        </p>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">GST E-Invoicing</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            label="IRN Applicability"
            description="Confirm IRN requirements with the Chartered Accountant before configuration."
          >
            {(props) => <Input {...props} readOnly />}
          </FormField>
        </div>
      </div>

      <div className="rounded-control border border-border p-4 sm:p-5">
        <h3 className="font-semibold text-ink">Export Configuration</h3>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField
            label="LUT Reference"
            description="Applicable only when a Letter of Undertaking is used."
          >
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField
            label="LUT Validity"
            description="Applicable only when a Letter of Undertaking is used."
          >
            {(props) => <Input {...props} readOnly />}
          </FormField>

          <FormField
            label="Export Tax Treatment"
            description="Tax treatment must follow the approved GST and export requirements."
          >
            {(props) => <Input {...props} readOnly />}
          </FormField>
        </div>
      </div>

      <p className="text-support text-muted">
        GST / Export Settings is currently read-only. Tax treatment
        configuration, editing, and saving will be enabled after the required
        approvals and backend integration are available.
      </p>
    </div>
  );
}
