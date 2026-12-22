import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";

import {
  getSafeErrorMessage,
  getSafeValidationFieldErrors,
} from "../../api/errors";
import type { MasterKind, MasterRecord } from "../../api/masters.schemas";
import { getSessionGeneration } from "../../api/sessionEvents";
import Breadcrumb from "../../components/common/Breadcrumb";
import PageHeader from "../../components/common/PageHeader";
import Button from "../../components/ui/Button";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import DataTable, { type DataTableColumn } from "../../components/ui/DataTable";
import Dialog from "../../components/ui/Dialog";
import ErrorState from "../../components/ui/ErrorState";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import LoadingState from "../../components/ui/LoadingState";
import Pagination from "../../components/ui/Pagination";
import SearchInput from "../../components/ui/SearchInput";
import Select from "../../components/ui/Select";
import {
  useCreateMasterMutation,
  useMasterListQuery,
  useTaxRateOptionsQuery,
  useUpdateMasterMutation,
  useUpdateMasterStatusMutation,
} from "../../hooks/useMasters";
import {
  MASTER_CONFIGS,
  buildMasterPayload,
  fieldLabel,
  formatMasterCell,
  getMasterErrorMessage,
  isCancelledMasterError,
  recordToFormValues,
  validateMasterForm,
  withMasterId,
  type MasterFormValues,
  type MasterSelectOption,
} from "./mastersHelpers";

const TABS: readonly { key: MasterKind; label: string }[] = [
  { key: "customers", label: "Customers" },
  { key: "services", label: "Services" },
  { key: "tax-rates", label: "Tax Rates" },
];

function resolveKind(section: string | null): MasterKind {
  return section === "services" || section === "tax-rates"
    ? section
    : "customers";
}

export default function MastersPage() {
  const [params, setParams] = useSearchParams();
  const kind = resolveKind(params.get("section"));
  const config = MASTER_CONFIGS[kind];

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [values, setValues] = useState<MasterFormValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<{
    row: MasterRecord;
  } | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const listQuery = useMasterListQuery(kind, {
    page,
    limit: pageSize,
    search: search.trim(),
    status:
      status === "active" || status === "inactive" || status === "all"
        ? status
        : "active",
    sortBy: "name",
    sortOrder: "asc",
  });

  const taxRateOptionsQuery = useTaxRateOptionsQuery(kind === "services");
  const createMutation = useCreateMasterMutation();
  const updateMutation = useUpdateMasterMutation();
  const statusMutation = useUpdateMasterStatusMutation();

  const taxRateRecords = useMemo(
    () => taxRateOptionsQuery.data ?? [],
    [taxRateOptionsQuery.data],
  );

  const taxRateNameById = useMemo(
    () => new Map(taxRateRecords.map((taxRate) => [taxRate.id, taxRate.name])),
    [taxRateRecords],
  );

  const taxRateOptions = useMemo<MasterSelectOption[]>(
    () =>
      taxRateRecords.map((taxRate) => ({
        value: taxRate.id,
        label: taxRate.active ? taxRate.name : `${taxRate.name} (inactive)`,
        disabled: !taxRate.active,
      })),
    [taxRateRecords],
  );

  const rows: MasterRecord[] = listQuery.data?.data ?? [];
  const totalRecords = listQuery.data?.pagination.totalRecords ?? 0;
  const busy =
    submitting ||
    createMutation.isPending ||
    updateMutation.isPending ||
    statusMutation.isPending;
  const listBusy = busy || listQuery.isFetching;

  const columns: DataTableColumn<MasterRecord>[] = [
    ...config.columns.map((key) => ({
      key,
      header: fieldLabel(kind, key),
      render: (row: MasterRecord) =>
        formatMasterCell(kind, key, row, taxRateNameById),
    })),
    {
      key: "active",
      header: "Status",
      render: (row: MasterRecord) => (row.active ? "Active" : "Inactive"),
    },
  ];

  function clearFeedback() {
    setSuccessMessage(null);
    setSubmissionError(null);
  }

  function openCreate() {
    setEditingId(null);
    setValues({});
    setErrors({});
    clearFeedback();
    setFormOpen(true);
  }

  function openEdit(row: MasterRecord) {
    setEditingId(row.id);
    setValues(recordToFormValues(kind, row));
    setErrors({});
    clearFeedback();
    setFormOpen(true);
  }

  function closeForm() {
    if (busy) {
      return;
    }

    setFormOpen(false);
    setEditingId(null);
    setErrors({});
  }

  async function save() {
    if (busy) {
      return;
    }

    setSuccessMessage(null);
    setSubmissionError(null);

    const nextErrors = validateMasterForm(kind, values);
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    let payload;

    try {
      payload = buildMasterPayload(kind, values);
    } catch {
      setSubmissionError("Please review the submitted information.");
      return;
    }

    const generation = getSessionGeneration();
    const wasEditing = editingId !== null;
    setSubmitting(true);

    try {
      if (editingId !== null) {
        await updateMutation.mutateAsync(withMasterId(payload, editingId));
      } else {
        await createMutation.mutateAsync(payload);
      }

      if (generation !== getSessionGeneration()) {
        return;
      }

      setFormOpen(false);
      setEditingId(null);
      setValues({});
      setErrors({});

      if (!wasEditing) {
        setPage(1);
      }

      setSuccessMessage(
        `${config.singular} ${wasEditing ? "updated" : "created"}.`,
      );
    } catch (error) {
      if (
        generation !== getSessionGeneration() ||
        isCancelledMasterError(error)
      ) {
        return;
      }

      const fieldErrors = getSafeValidationFieldErrors(
        error,
        config.approvedFieldMessages,
      );

      if (fieldErrors.length > 0) {
        setErrors(
          Object.fromEntries(
            fieldErrors.map((fieldError) => [
              fieldError.field,
              fieldError.message,
            ]),
          ),
        );
      }

      setSubmissionError(getMasterErrorMessage(error, kind));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmStatus() {
    if (!pending || statusMutation.isPending) {
      return;
    }

    const target = pending;
    const nextActive = !target.row.active;
    const generation = getSessionGeneration();

    clearFeedback();

    try {
      await statusMutation.mutateAsync({
        kind,
        id: target.row.id,
        active: nextActive,
      });

      if (generation !== getSessionGeneration()) {
        return;
      }

      setPending(null);
      setSuccessMessage(
        `${config.singular} ${nextActive ? "activated" : "deactivated"}.`,
      );
    } catch (error) {
      if (
        generation !== getSessionGeneration() ||
        isCancelledMasterError(error)
      ) {
        return;
      }

      setPending(null);
      setSubmissionError(getMasterErrorMessage(error, kind));
    }
  }

  function selectTab(nextKind: MasterKind) {
    setParams({ section: nextKind });
    setSearch("");
    setStatus("active");
    setPage(1);
    setFormOpen(false);
    setEditingId(null);
    setPending(null);
    setErrors({});
    clearFeedback();
  }

  return (
    <>
      <Breadcrumb items={[{ label: "Masters" }, { label: config.title }]} />

      <PageHeader
        title="Masters"
        description="Manage customer, service and tax master records."
        actions={
          <Button onClick={openCreate} disabled={busy}>
            Add {config.singular}
          </Button>
        }
      />

      {(successMessage || submissionError) && (
        <div className="mb-4 space-y-3">
          {successMessage && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-control border border-primary/30 bg-primary/5 p-3 text-label text-primary"
            >
              {successMessage}
            </div>
          )}

          {submissionError && (
            <div
              role="alert"
              className="rounded-control border border-error/30 bg-error/5 p-3 text-label text-error"
            >
              {submissionError}
            </div>
          )}
        </div>
      )}

      <section
        className="ui-panel mb-4 overflow-hidden"
        aria-label="Masters sections"
      >
        <nav
          className="flex gap-1 overflow-x-auto px-3"
          aria-label="Masters navigation"
        >
          {TABS.map((tab) => (
            <button
              type="button"
              key={tab.key}
              aria-current={kind === tab.key ? "page" : undefined}
              className={`min-h-11 shrink-0 border-b-2 px-3 text-label ${kind === tab.key ? "border-primary font-semibold text-primary" : "border-transparent text-ink"}`}
              onClick={() => selectTab(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </section>

      <section
        className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        aria-label="Master filters"
      >
        <div className="w-full sm:max-w-sm">
          <SearchInput
            label={`Search ${config.title}`}
            placeholder={`Search ${config.title.toLowerCase()}...`}
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
        </div>

        <label className="text-label font-medium">
          Status
          <Select
            className="mt-1"
            value={status}
            disabled={listBusy}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
            options={[
              { value: "active", label: "Active" },
              { value: "inactive", label: "Inactive" },
              { value: "all", label: "All" },
            ]}
          />
        </label>
      </section>

      {listQuery.isPending ? (
        <LoadingState title={`Loading ${config.title.toLowerCase()}...`} />
      ) : listQuery.isError ? (
        <ErrorState
          title={`Unable to load ${config.title.toLowerCase()}`}
          description={getSafeErrorMessage(listQuery.error)}
          onRetry={() => {
            void listQuery.refetch();
          }}
          retrying={listQuery.isFetching}
        />
      ) : (
        <>
          <DataTable
            ariaLabel={`${config.title} list`}
            columns={columns}
            rows={rows}
            getRowKey={(row) => row.id}
            emptyMessage={`No ${config.title.toLowerCase()} found.`}
            renderRowActions={(row) => (
              <>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => openEdit(row)}
                >
                  Edit
                </Button>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => {
                    clearFeedback();
                    setPending({ row });
                  }}
                >
                  {row.active ? "Deactivate" : "Activate"}
                </Button>
              </>
            )}
          />

          <Pagination
            page={page}
            pageSize={pageSize}
            totalRecords={totalRecords}
            disabled={listBusy}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        </>
      )}

      <Dialog
        open={formOpen}
        title={`${editingId ? "Edit" : "Add"} ${config.singular}`}
        description="Complete the fields and save to the server."
        onClose={closeForm}
        size="lg"
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={closeForm}>
              Cancel
            </Button>
            <button
              type="submit"
              form="master-form"
              className="ui-button ui-button-primary"
              disabled={busy}
            >
              {submitting ? "Saving..." : `Save ${config.singular}`}
            </button>
          </>
        }
      >
        <form
          id="master-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          {config.fields.map((field) => {
            const options =
              field.key === "taxRateId" ? taxRateOptions : field.options;
            const placeholder =
              field.key === "taxRateId"
                ? "No default tax rate"
                : field.key === "category"
                  ? "Not specified"
                  : "Select an option";

            return (
              <FormField
                key={field.key}
                label={field.label}
                required={field.required}
                error={errors[field.key]}
              >
                {(props) =>
                  options ? (
                    <Select
                      {...props}
                      value={values[field.key] ?? ""}
                      options={options}
                      placeholder={placeholder}
                      disabled={busy}
                      onChange={(event) =>
                        setValues((previous) => ({
                          ...previous,
                          [field.key]: event.target.value,
                        }))
                      }
                    />
                  ) : (
                    <Input
                      {...props}
                      type={
                        field.type === "number"
                          ? "number"
                          : field.type === "date"
                            ? "date"
                            : field.type === "email"
                              ? "email"
                              : field.type === "tel"
                                ? "tel"
                                : "text"
                      }
                      value={values[field.key] ?? ""}
                      min={field.type === "number" ? 0 : undefined}
                      max={field.key === "dueDays" ? 365 : undefined}
                      step={
                        field.key === "dueDays"
                          ? 1
                          : field.type === "number"
                            ? "any"
                            : undefined
                      }
                      disabled={busy}
                      onChange={(event) =>
                        setValues((previous) => ({
                          ...previous,
                          [field.key]: event.target.value,
                        }))
                      }
                    />
                  )
                }
              </FormField>
            );
          })}
        </form>
      </Dialog>

      <ConfirmDialog
        open={pending !== null}
        title={`${pending?.row.active ? "Deactivate" : "Activate"} ${config.singular}`}
        message={
          pending
            ? `${pending.row.active ? "Deactivate" : "Activate"} ${pending.row.name}? This updates the record status on the server.`
            : ""
        }
        confirmLabel={pending?.row.active ? "Deactivate" : "Activate"}
        loading={statusMutation.isPending}
        loadingText="Updating..."
        onClose={() => {
          if (!statusMutation.isPending) {
            setPending(null);
          }
        }}
        onConfirm={() => {
          void handleConfirmStatus();
        }}
      />
    </>
  );
}
