import InvoiceDuplicateSection from "./InvoiceDuplicateSection";
import SettlementSection from "./SettlementSection";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";

import { getSafeErrorMessage } from "../../api/errors";
import {
  emailReconcileInputSchema,
  emailSendInputSchema,
  invoiceCancelInputSchema,
  invoiceIrnInputSchema,
  type EmailAttempt,
  type InvoiceDetail,
} from "../../api/invoices.schemas";
import {
  useAttachInvoiceIrnMutation,
  useCancelInvoiceMutation,
  useDownloadInvoicePdfMutation,
  useGenerateInvoicePdfMutation,
  useInvoiceDetailQuery,
  useInvoiceEmailsQuery,
  useIssueInvoiceMutation,
  useReconcileInvoiceEmailMutation,
  useSendInvoiceEmailMutation,
} from "../../hooks/useInvoices";
import Breadcrumb from "../../components/common/Breadcrumb";
import PageHeader from "../../components/common/PageHeader";
import Button from "../../components/ui/Button";
import Checkbox from "../../components/ui/Checkbox";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import DataTable, { type DataTableColumn } from "../../components/ui/DataTable";
import ErrorState from "../../components/ui/ErrorState";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import LoadingState from "../../components/ui/LoadingState";
import Select from "../../components/ui/Select";
import Textarea from "../../components/ui/Textarea";
import {
  EMAIL_STATUS_LABELS,
  INVOICE_DOCUMENT_TYPE_LABELS,
  INVOICE_PAYMENT_STATUS_LABELS,
  INVOICE_STATUS_LABELS,
  INVOICE_TAX_TREATMENT_LABELS,
  quoteVersion,
  zodIssuesToFieldErrors,
} from "./invoiceFormHelpers";

export default function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useInvoiceDetailQuery(id);

  if (!id) {
    return (
      <div className="min-h-screen">
        <ErrorState
          title="Invoice not found"
          description="The invoice you requested does not exist."
        />
      </div>
    );
  }

  if (query.isPending) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingState title="Loading invoice..." />
      </div>
    );
  }

  if (query.isError) {
    return (
      <div className="min-h-screen">
        <ErrorState
          title="Unable to load invoice"
          description={getSafeErrorMessage(query.error)}
          onRetry={() => {
            void query.refetch();
          }}
        />
      </div>
    );
  }

  const invoice = query.data?.data;

  if (!invoice) {
    return (
      <div className="min-h-screen">
        <ErrorState
          title="Invoice not found"
          description="The invoice you requested does not exist."
        />
      </div>
    );
  }

  return <InvoiceDetailContent key={invoice.id} invoice={invoice} />;
}

function InvoiceDetailContent({ invoice }: { invoice: InvoiceDetail }) {
  const navigate = useNavigate();

  const [feedback, setFeedback] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const [issueOpen, setIssueOpen] = useState(false);
  const [pdfPreview, setPdfPreview] = useState<{ id: string; url: string } | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const previewRequestRef = useRef(0);
  useEffect(() => {
    return () => {
      previewRequestRef.current += 1;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    };
  }, []);

  function closePdfPreview() {
    previewRequestRef.current += 1;
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    setPdfPreview(null);
  }

  // IRN form state. `verifiedAgainstApprovedIrp` is never pre-checked.
  const [irnValues, setIrnValues] = useState({
    irn: "",
    ackNo: "",
    ackAt: "",
    signedQr: "",
    signedResponse: "",
  });
  const [irnVerified, setIrnVerified] = useState(false);
  const [irnErrors, setIrnErrors] = useState<Record<string, string>>({});

  // Cancel form state.
  const [cancelValues, setCancelValues] = useState({
    reason: "",
    cancellationReference: "",
  });
  const [cancelErrors, setCancelErrors] = useState<Record<string, string>>({});

  // Email send form state.
  const [emailValues, setEmailValues] = useState({
    to: "",
    cc: "",
    subject: "",
    message: "",
  });
  const [emailErrors, setEmailErrors] = useState<Record<string, string>>({});

  // Reconcile state.
  const [reconcileKey, setReconcileKey] = useState<string | null>(null);
  const [reconcileStatus, setReconcileStatus] = useState<"SENT" | "FAILED">(
    "SENT",
  );
  const [reconcileReason, setReconcileReason] = useState("");

  const issueMutation = useIssueInvoiceMutation();
  const attachIrnMutation = useAttachInvoiceIrnMutation();
  const cancelMutation = useCancelInvoiceMutation();
  const generatePdfMutation = useGenerateInvoicePdfMutation();
  const downloadPdfMutation = useDownloadInvoicePdfMutation();
  const sendEmailMutation = useSendInvoiceEmailMutation();
  const reconcileMutation = useReconcileInvoiceEmailMutation();
  const emailsQuery = useInvoiceEmailsQuery(invoice.id);

  const emails: EmailAttempt[] = emailsQuery.data?.data ?? [];

  const status = invoice.status;
  const canEdit = status === "DRAFT";
  const canIssue = status === "DRAFT";
  const canAttachIrn = status === "PENDING_IRN";
  const canCancel = status === "ISSUED" || status === "PENDING_IRN";
  const canUsePdf = status === "ISSUED";
  const canSendEmail = status === "ISSUED";

  const taxSnapshot = invoice.snapshot?.tax as
    { irnApplicability?: string } | undefined;
  const requiresCancellationReference =
    taxSnapshot?.irnApplicability === "APPLICABLE";

  async function handleIssue() {
    try {
      await issueMutation.mutateAsync({
        id: invoice.id,
        ifMatch: quoteVersion(invoice.version),
      });
      setIssueOpen(false);
      setFeedback({ kind: "success", text: "Invoice issued." });
    } catch (error) {
      setIssueOpen(false);
      setFeedback({
        kind: "error",
        text: getSafeErrorMessage(error),
      });
    }
  }

  async function handleAttachIrn() {
    setIrnErrors({});

    let ackAtIso = "";
    if (irnValues.ackAt.trim() !== "") {
      const parsedDate = new Date(irnValues.ackAt);
      if (Number.isNaN(parsedDate.getTime())) {
        setIrnErrors({ ackAt: "Enter a valid acknowledgment date." });
        return;
      }
      ackAtIso = parsedDate.toISOString();
    }

    const parsed = invoiceIrnInputSchema.safeParse({
      irn: irnValues.irn.trim(),
      ackNo: irnValues.ackNo.trim(),
      ackAt: ackAtIso,
      signedQr: irnValues.signedQr.trim(),
      signedResponse: irnValues.signedResponse.trim(),
      verifiedAgainstApprovedIrp: irnVerified,
    });

    if (!parsed.success) {
      const errors = zodIssuesToFieldErrors(parsed.error);
      if (!irnVerified) {
        errors.verifiedAgainstApprovedIrp =
          "Confirm the IRP verification before attaching the IRN.";
      }
      setIrnErrors(errors);
      return;
    }

    try {
      await attachIrnMutation.mutateAsync({
        id: invoice.id,
        input: parsed.data,
        ifMatch: quoteVersion(invoice.version),
      });
      setIrnValues({
        irn: "",
        ackNo: "",
        ackAt: "",
        signedQr: "",
        signedResponse: "",
      });
      setIrnVerified(false);
      setFeedback({ kind: "success", text: "IRN details attached." });
    } catch (error) {
      setFeedback({ kind: "error", text: getSafeErrorMessage(error) });
    }
  }

  async function handleCancel() {
    setCancelErrors({});

    const input = {
      reason: cancelValues.reason.trim(),
      cancellationReference:
        cancelValues.cancellationReference.trim() === ""
          ? null
          : cancelValues.cancellationReference.trim(),
    };

    const parsed = invoiceCancelInputSchema.safeParse(input);

    if (!parsed.success) {
      setCancelErrors(zodIssuesToFieldErrors(parsed.error));
      return;
    }

    if (
      requiresCancellationReference &&
      parsed.data.cancellationReference === null
    ) {
      setCancelErrors({
        cancellationReference:
          "Cancellation reference is required for IRN-applicable invoices.",
      });
      return;
    }

    try {
      await cancelMutation.mutateAsync({
        id: invoice.id,
        input: parsed.data,
        ifMatch: quoteVersion(invoice.version),
      });
      setCancelValues({ reason: "", cancellationReference: "" });
      setFeedback({ kind: "success", text: "Invoice cancelled." });
    } catch (error) {
      setFeedback({ kind: "error", text: getSafeErrorMessage(error) });
    }
  }

  async function handleGeneratePdf() {
    try {
      const response = await generatePdfMutation.mutateAsync(invoice.id);
      setFeedback({
        kind: "success",
        text: `PDF ready (SHA-256: ${response.data.sha256}).`,
      });
    } catch (error) {
      setFeedback({ kind: "error", text: getSafeErrorMessage(error) });
    }
  }

  async function handlePreviewPdf() {
    closePdfPreview();
    const request = previewRequestRef.current;
    try {
      const blob = await downloadPdfMutation.mutateAsync({ id: invoice.id, download: false });
      if (request !== previewRequestRef.current) return;
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;
      setPdfPreview({ id: invoice.id, url });
    } catch (error) {
      if (request !== previewRequestRef.current) return;
      setFeedback({ kind: "error", text: getSafeErrorMessage(error) });
    }
  }

  async function handleDownloadPdf() {
    try {
      const blob = await downloadPdfMutation.mutateAsync({
        id: invoice.id,
        download: true,
      });
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `invoice-${invoice.invoiceNo || invoice.id}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      setFeedback({ kind: "error", text: getSafeErrorMessage(error) });
    }
  }

  async function handleSendEmail() {
    setEmailErrors({});

    const deliveryKey = crypto.randomUUID();
    const input = {
      deliveryKey,
      to: emailValues.to.trim(),
      cc: emailValues.cc
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
      subject: emailValues.subject.trim(),
      message: emailValues.message,
    };

    const parsed = emailSendInputSchema.safeParse(input);

    if (!parsed.success) {
      setEmailErrors(zodIssuesToFieldErrors(parsed.error));
      return;
    }

    try {
      const response = await sendEmailMutation.mutateAsync({
        id: invoice.id,
        input: parsed.data,
      });
      setEmailValues({ to: "", cc: "", subject: "", message: "" });
      setFeedback({
        kind: "success",
        text: `Email attempt recorded with status ${response.data.status}. SENT means SMTP acceptance, not inbox delivery.`,
      });
    } catch (error) {
      setFeedback({ kind: "error", text: getSafeErrorMessage(error) });
    }
  }

  async function handleReconcile(key: string) {
    const parsed = emailReconcileInputSchema.safeParse({
      status: reconcileStatus,
      reason: reconcileReason.trim(),
    });

    if (!parsed.success) {
      setFeedback({
        kind: "error",
        text:
          Object.values(zodIssuesToFieldErrors(parsed.error))[0] ??
          "Please review the reconciliation details.",
      });
      return;
    }

    try {
      await reconcileMutation.mutateAsync({
        id: invoice.id,
        key,
        input: parsed.data,
      });
      setReconcileKey(null);
      setReconcileReason("");
      setFeedback({ kind: "success", text: "Email status reconciled." });
    } catch (error) {
      setFeedback({ kind: "error", text: getSafeErrorMessage(error) });
    }
  }

  const emailColumns: DataTableColumn<EmailAttempt>[] = [
    {
      key: "to",
      header: "To",
      render: (row) => row.to,
    },
    {
      key: "subject",
      header: "Subject",
      render: (row) => row.subject,
    },
    {
      key: "status",
      header: "Status",
      render: (row) => EMAIL_STATUS_LABELS[row.status] ?? row.status,
    },
    {
      key: "sentAt",
      header: "Sent at",
      render: (row) => row.sentAt ?? "—",
    },
    {
      key: "errorMessage",
      header: "Error",
      render: (row) => row.errorMessage ?? "—",
    },
    {
      key: "actions",
      header: "Actions",
      render: (row) =>
        row.status === "UNKNOWN" || row.status === "PENDING" ? (
          <Button
            variant="secondary"
            onClick={() => {
              setReconcileKey(row.deliveryKey);
              setReconcileStatus("SENT");
              setReconcileReason("");
            }}
          >
            Reconcile
          </Button>
        ) : (
          "—"
        ),
    },
  ];

  return (
    <div className="min-h-screen">
      <Breadcrumb
        items={[
          { label: "Invoices" },
          { label: invoice.invoiceNo || invoice.id },
        ]}
      />

      <PageHeader
        title={invoice.invoiceNo || `Draft invoice #${invoice.id}`}
        description={`Invoice date ${invoice.invoiceDate} · ${INVOICE_STATUS_LABELS[status] ?? status}`}
        actions={
          canEdit ? (
            <Button
              variant="secondary"
              onClick={() => navigate(`/invoices/${invoice.id}/edit`)}
            >
              Edit Invoice
            </Button>
          ) : undefined
        }
      />

      {invoice.billingPlanId && <p><Link to={`/billing-plans/${invoice.billingPlanId}`}>Open billing plan</Link></p>}
      {invoice.sourceInvoiceId && <p><Link to={`/invoices/${invoice.sourceInvoiceId}`}>Open source invoice</Link></p>}
      <InvoiceDuplicateSection invoice={invoice} />
      {feedback && (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={
            feedback.kind === "error"
              ? "mb-4 rounded-control border border-error/30 bg-error/5 p-3 text-label text-error"
              : "mb-4 rounded-control border border-primary/30 bg-primary/5 p-3 text-label text-primary"
          }
        >
          {feedback.text}
        </div>
      )}

      <section className="ui-panel mb-4 p-4" aria-label="Invoice summary">
        <h2 className="ui-section-title mb-4">Invoice summary</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="text-label text-muted">Invoice number</p>
            <p className="text-ink font-medium">{invoice.invoiceNo ?? "—"}</p>
          </div>
          <div>
            <p className="text-label text-muted">Status</p>
            <p className="text-ink font-medium">
              {INVOICE_STATUS_LABELS[status] ?? status}
            </p>
          </div>
          <div>
            <p className="text-label text-muted">Payment status</p>
            <p className="text-ink font-medium">
              {INVOICE_PAYMENT_STATUS_LABELS[invoice.paymentStatus] ??
                invoice.paymentStatus}
            </p>
          </div>
          <div>
            <p className="text-label text-muted">Customer</p>
            <p className="text-ink font-medium">{invoice.customerName}</p>
          </div>
          <div>
            <p className="text-label text-muted">Document type</p>
            <p className="text-ink font-medium">
              {INVOICE_DOCUMENT_TYPE_LABELS[invoice.documentType] ??
                invoice.documentType}
            </p>
          </div>
          <div>
            <p className="text-label text-muted">Tax treatment</p>
            <p className="text-ink font-medium">
              {INVOICE_TAX_TREATMENT_LABELS[invoice.taxTreatment] ??
                invoice.taxTreatment}
            </p>
          </div>
          <div>
            <p className="text-label text-muted">Invoice date</p>
            <p className="text-ink font-medium">{invoice.invoiceDate}</p>
          </div>
          <div>
            <p className="text-label text-muted">Due date</p>
            <p className="text-ink font-medium">{invoice.dueDate}</p>
          </div>
          <div>
            <p className="text-label text-muted">Financial year</p>
            <p className="text-ink font-medium">{invoice.financialYear}</p>
          </div>
          <div>
            <p className="text-label text-muted">Currency</p>
            <p className="text-ink font-medium">{invoice.currency}</p>
          </div>
          <div>
            <p className="text-label text-muted">Place of supply</p>
            <p className="text-ink font-medium">
              {invoice.placeOfSupply ?? "—"}
            </p>
          </div>
          <div>
            <p className="text-label text-muted">PO reference</p>
            <p className="text-ink font-medium">{invoice.poReference ?? "—"}</p>
          </div>
        </div>

        {invoice.cancelledAt && (
          <div className="mt-4 rounded-control border border-error/30 p-3">
            <h3 className="text-label font-semibold">Cancellation</h3>
            <p className="text-label">Reason: {invoice.cancellationReason}</p>
            <p className="text-label">
              Reference: {invoice.cancellationReference ?? "—"}
            </p>
            <p className="text-label">Cancelled at: {invoice.cancelledAt}</p>
          </div>
        )}
      </section>

      <section className="ui-panel mb-4 p-4" aria-label="Invoice totals">
        <h2 className="ui-section-title mb-4">Totals</h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {[
            ["Subtotal", invoice.totals.subtotal],
            ["Discount", invoice.totals.discountTotal],
            ["Taxable", invoice.totals.taxableTotal],
            ["CGST", invoice.totals.cgstTotal],
            ["SGST/UTGST", invoice.totals.sgstUtgstTotal],
            ["IGST", invoice.totals.igstTotal],
            ["Round off", invoice.totals.roundOff],
            ["Grand total", invoice.totals.grandTotal],
            ["Total in INR", invoice.totals.totalInr],
          ].map(([label, value]) => (
            <div key={label}>
              <p className="text-label text-muted">{label}</p>
              <p className="text-ink font-medium">{value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-4" aria-label="Invoice line items">
        <h2 className="ui-section-title mb-3">Line items</h2>
        <DataTable
          ariaLabel="Invoice line items"
          columns={[
            {
              key: "lineNo",
              header: "#",
              render: (line) => line.lineNo,
            },
            {
              key: "description",
              header: "Description",
              render: (line) => line.description,
            },
            {
              key: "quantity",
              header: "Qty",
              align: "right",
              render: (line) => line.quantity,
            },
            {
              key: "unitRate",
              header: "Rate",
              align: "right",
              render: (line) => line.unitRate,
            },
            {
              key: "gstRate",
              header: "GST %",
              align: "right",
              render: (line) => line.gstRate,
            },
            {
              key: "lineTotal",
              header: "Line total",
              align: "right",
              render: (line) => line.lineTotal,
            },
          ]}
          rows={invoice.lines}
          getRowKey={(line) => line.id}
          emptyMessage="No line items."
        />
      </section>

      {/* Status-gated actions */}
      <section className="ui-panel mb-4 p-4" aria-label="Invoice actions">
        <h2 className="ui-section-title mb-4">Actions</h2>

        <div className="flex flex-wrap gap-2">
          {canIssue && (
            <Button
              onClick={() => setIssueOpen(true)}
              loading={issueMutation.isPending}
              loadingText="Issuing..."
            >
              Issue Invoice
            </Button>
          )}

          {canUsePdf && (
            <>
              <Button
                variant="secondary"
                onClick={() => void handleGeneratePdf()}
                loading={generatePdfMutation.isPending}
                loadingText="Generating..."
              >
                Generate PDF
              </Button>
              <Button variant="secondary" onClick={() => void handlePreviewPdf()} disabled={downloadPdfMutation.isPending}>
                Prepare PDF preview
              </Button>
              {pdfPreview?.id === invoice.id && (
                <div className="flex flex-wrap items-center gap-2">
                  <a className="text-primary underline" href={pdfPreview.url} target="_blank" rel="noopener noreferrer">Open PDF / Print</a>
                  <span className="text-label text-muted">Use Print in the PDF viewer.</span>
                  <Button variant="secondary" onClick={closePdfPreview}>Close preview</Button>
                </div>
              )}
              <Button
                variant="secondary"
                onClick={() => void handleDownloadPdf()}
                loading={downloadPdfMutation.isPending}
                loadingText="Downloading..."
              >
                Download PDF
              </Button>
            </>
          )}

          {!canIssue && !canUsePdf && !canAttachIrn && !canCancel && (
            <p className="text-label text-muted">
              No actions are available for this invoice status.
            </p>
          )}
        </div>

        {canAttachIrn && (
          <div className="mt-4 space-y-3" aria-label="Attach IRN">
            <h3 className="text-label font-semibold">Attach IRN</h3>
            <p className="text-support text-muted">
              Enter the approved IRP response details. The server verifies the
              QR signature only when the IRP public key is configured.
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="IRN" required error={irnErrors.irn}>
                {(props) => (
                  <Input
                    {...props}
                    value={irnValues.irn}
                    disabled={attachIrnMutation.isPending}
                    onChange={(event) =>
                      setIrnValues((previous) => ({
                        ...previous,
                        irn: event.target.value,
                      }))
                    }
                  />
                )}
              </FormField>

              <FormField
                label="Acknowledgement number"
                required
                error={irnErrors.ackNo}
              >
                {(props) => (
                  <Input
                    {...props}
                    value={irnValues.ackNo}
                    disabled={attachIrnMutation.isPending}
                    onChange={(event) =>
                      setIrnValues((previous) => ({
                        ...previous,
                        ackNo: event.target.value,
                      }))
                    }
                  />
                )}
              </FormField>

              <FormField
                label="Acknowledgement date"
                required
                error={irnErrors.ackAt}
              >
                {(props) => (
                  <Input
                    {...props}
                    type="datetime-local"
                    value={irnValues.ackAt}
                    disabled={attachIrnMutation.isPending}
                    onChange={(event) =>
                      setIrnValues((previous) => ({
                        ...previous,
                        ackAt: event.target.value,
                      }))
                    }
                  />
                )}
              </FormField>
            </div>

            <FormField
              label="Signed QR payload"
              required
              error={irnErrors.signedQr}
            >
              {(props) => (
                <Textarea
                  {...props}
                  value={irnValues.signedQr}
                  disabled={attachIrnMutation.isPending}
                  onChange={(event) =>
                    setIrnValues((previous) => ({
                      ...previous,
                      signedQr: event.target.value,
                    }))
                  }
                />
              )}
            </FormField>

            <FormField
              label="Signed response"
              required
              error={irnErrors.signedResponse}
            >
              {(props) => (
                <Textarea
                  {...props}
                  value={irnValues.signedResponse}
                  disabled={attachIrnMutation.isPending}
                  onChange={(event) =>
                    setIrnValues((previous) => ({
                      ...previous,
                      signedResponse: event.target.value,
                    }))
                  }
                />
              )}
            </FormField>

            <Checkbox
              label="I verified these values against the approved IRP"
              checked={irnVerified}
              disabled={attachIrnMutation.isPending}
              onChange={(event) => setIrnVerified(event.target.checked)}
              error={irnErrors.verifiedAgainstApprovedIrp}
            />

            <Button
              variant="secondary"
              onClick={() => void handleAttachIrn()}
              loading={attachIrnMutation.isPending}
              loadingText="Attaching..."
            >
              Attach IRN
            </Button>
          </div>
        )}

        {canCancel && (
          <div className="mt-4 space-y-3" aria-label="Cancel invoice">
            <h3 className="text-label font-semibold">Cancel invoice</h3>
            <p className="text-support text-muted">
              Pending or uncertain email deliveries must be reconciled before
              cancellation.
            </p>

            <FormField
              label="Cancellation reason"
              required
              error={cancelErrors.reason}
            >
              {(props) => (
                <Input
                  {...props}
                  value={cancelValues.reason}
                  disabled={cancelMutation.isPending}
                  onChange={(event) =>
                    setCancelValues((previous) => ({
                      ...previous,
                      reason: event.target.value,
                    }))
                  }
                />
              )}
            </FormField>

            <FormField
              label="Cancellation reference"
              required={requiresCancellationReference}
              error={cancelErrors.cancellationReference}
            >
              {(props) => (
                <Input
                  {...props}
                  value={cancelValues.cancellationReference}
                  disabled={cancelMutation.isPending}
                  onChange={(event) =>
                    setCancelValues((previous) => ({
                      ...previous,
                      cancellationReference: event.target.value,
                    }))
                  }
                />
              )}
            </FormField>

            <Button
              variant="secondary"
              onClick={() => void handleCancel()}
              loading={cancelMutation.isPending}
              loadingText="Cancelling..."
            >
              Cancel Invoice
            </Button>
          </div>
        )}
      </section>

      {/* Email operations */}
      <section className="ui-panel mb-4 p-4" aria-label="Invoice emails">
        <h2 className="ui-section-title mb-4">Email history</h2>

        {emailsQuery.isPending ? (
          <LoadingState title="Loading email history..." variant="inline" />
        ) : emailsQuery.isError ? (
          <ErrorState
            title="Unable to load email history"
            description={getSafeErrorMessage(emailsQuery.error)}
            onRetry={() => {
              void emailsQuery.refetch();
            }}
          />
        ) : (
          <DataTable
            ariaLabel="Invoice emails"
            columns={emailColumns}
            rows={emails}
            getRowKey={(row) => row.id}
            emptyMessage="No email attempts."
          />
        )}

        {reconcileKey && (
          <div className="mt-4 space-y-3 rounded-control border border-border p-3">
            <h3 className="text-label font-semibold">
              Reconcile email attempt
            </h3>
            <p className="text-support text-muted">
              Reconcile only after checking SMTP provider evidence. Never
              auto-retry uncertain sends.
            </p>

            <FormField label="Outcome" required>
              {(props) => (
                <Select
                  {...props}
                  value={reconcileStatus}
                  disabled={reconcileMutation.isPending}
                  options={[
                    { value: "SENT", label: "Sent" },
                    { value: "FAILED", label: "Failed" },
                  ]}
                  onChange={(event) =>
                    setReconcileStatus(event.target.value as "SENT" | "FAILED")
                  }
                />
              )}
            </FormField>

            <FormField label="Reason" required>
              {(props) => (
                <Input
                  {...props}
                  value={reconcileReason}
                  disabled={reconcileMutation.isPending}
                  onChange={(event) => setReconcileReason(event.target.value)}
                />
              )}
            </FormField>

            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={() => void handleReconcile(reconcileKey)}
                loading={reconcileMutation.isPending}
                loadingText="Reconciling..."
              >
                Save reconciliation
              </Button>
              <Button
                variant="secondary"
                onClick={() => setReconcileKey(null)}
                disabled={reconcileMutation.isPending}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}

        {canSendEmail && (
          <div className="mt-6 space-y-3" aria-label="Send invoice email">
            <h3 className="text-label font-semibold">Send invoice email</h3>
            <p className="text-support text-muted">
              SENT means SMTP acceptance, not inbox delivery. UNKNOWN or PENDING
              attempts need manual reconciliation.
            </p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField label="To" required error={emailErrors.to}>
                {(props) => (
                  <Input
                    {...props}
                    type="email"
                    value={emailValues.to}
                    disabled={sendEmailMutation.isPending}
                    onChange={(event) =>
                      setEmailValues((previous) => ({
                        ...previous,
                        to: event.target.value,
                      }))
                    }
                  />
                )}
              </FormField>

              <FormField label="CC" error={emailErrors.cc}>
                {(props) => (
                  <Input
                    {...props}
                    value={emailValues.cc}
                    disabled={sendEmailMutation.isPending}
                    onChange={(event) =>
                      setEmailValues((previous) => ({
                        ...previous,
                        cc: event.target.value,
                      }))
                    }
                  />
                )}
              </FormField>

              <FormField label="Subject" required error={emailErrors.subject}>
                {(props) => (
                  <Input
                    {...props}
                    value={emailValues.subject}
                    disabled={sendEmailMutation.isPending}
                    onChange={(event) =>
                      setEmailValues((previous) => ({
                        ...previous,
                        subject: event.target.value,
                      }))
                    }
                  />
                )}
              </FormField>
            </div>

            <FormField label="Message" error={emailErrors.message}>
              {(props) => (
                <Textarea
                  {...props}
                  value={emailValues.message}
                  disabled={sendEmailMutation.isPending}
                  onChange={(event) =>
                    setEmailValues((previous) => ({
                      ...previous,
                      message: event.target.value,
                    }))
                  }
                />
              )}
            </FormField>

            <Button
              variant="secondary"
              onClick={() => void handleSendEmail()}
              loading={sendEmailMutation.isPending}
              loadingText="Sending..."
            >
              Send Invoice Email
            </Button>
          </div>
        )}
      </section>

      {invoice.status === "ISSUED" && <SettlementSection key={invoice.id} invoice={invoice} />}

      <ConfirmDialog
        open={issueOpen}
        title="Issue invoice"
        message="Issue this invoice? The server allocates the next invoice number and freezes the invoice data."
        confirmLabel="Issue invoice"
        loading={issueMutation.isPending}
        loadingText="Issuing..."
        onConfirm={handleIssue}
        onClose={() => setIssueOpen(false)}
      />
    </div>
  );
}
