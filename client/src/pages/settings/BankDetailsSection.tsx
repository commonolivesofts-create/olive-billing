import { useState } from "react";

import { zodResolver } from "@hookform/resolvers/zod";

import { getSafeErrorMessage } from "../../api/errors";
import { getSessionGeneration } from "../../api/sessionEvents";
import {
  bankAccountInputSchema,
  type BankAccount,
  type BankAccountInput,
} from "../../api/settings.schemas";
import Button from "../../components/ui/Button";
import Checkbox from "../../components/ui/Checkbox";
import ConfirmDialog from "../../components/ui/ConfirmDialog";
import EmptyState from "../../components/ui/EmptyState";
import ErrorState from "../../components/ui/ErrorState";
import FormField from "../../components/ui/FormField";
import Input from "../../components/ui/Input";
import LoadingState from "../../components/ui/LoadingState";
import {
  useBankAccountsQuery,
  useCreateBankAccountMutation,
  useDeleteBankAccountMutation,
  useSetDefaultBankAccountMutation,
  useUpdateBankAccountMutation,
} from "../../hooks/useSettings";
import useValidatedForm from "../../hooks/useValidatedForm";

import SettingsFeedback from "./SettingsFeedback";
import {
  emptyToNull,
  handleSettingsMutationError,
  isCancelledApiError,
  isConflictApiError,
} from "./settingsHelpers";

const DEFAULT_BANK_VALUES: BankAccountInput = {
  bankName: "",
  accountHolder: "",
  accountNumber: "",
  ifsc: "",
  swift: null,
  branch: "",
  upiId: null,
  isDefault: false,
};

const APPROVED_BANK_FIELDS: Readonly<Record<keyof BankAccountInput, string>> = {
  bankName: "Enter a valid bank name.",
  accountHolder: "Enter a valid account holder name.",
  accountNumber: "Enter a numeric account number (6 to 34 digits).",
  ifsc: "Enter a valid 11-character uppercase IFSC code.",
  swift: "Enter a valid SWIFT code (up to 11 characters).",
  branch: "Enter a valid branch name.",
  upiId: "Enter a valid UPI ID.",
  isDefault: "Select a valid default status.",
};

type BankFormMode =
  { kind: "create" } | { kind: "edit"; bank: BankAccount } | null;

export default function BankDetailsSection() {
  const banksQuery = useBankAccountsQuery();
  const createMutation = useCreateBankAccountMutation();
  const updateMutation = useUpdateBankAccountMutation();
  const deleteMutation = useDeleteBankAccountMutation();
  const setDefaultMutation = useSetDefaultBankAccountMutation();

  const [formMode, setFormMode] = useState<BankFormMode>(null);
  const [pendingDeleteBank, setPendingDeleteBank] =
    useState<BankAccount | null>(null);
  const [activeDefaultId, setActiveDefaultId] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);

  const { form, isProcessing, createSubmitHandler } =
    useValidatedForm<BankAccountInput>({
      resolver: zodResolver(bankAccountInputSchema),
      defaultValues: DEFAULT_BANK_VALUES,
    });

  const {
    register,
    reset,
    setError,
    formState: { errors },
  } = form;

  const busy =
    isProcessing ||
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending ||
    setDefaultMutation.isPending;

  function openCreateForm(isFirstBank: boolean) {
    setSuccessMessage(null);
    setSubmissionError(null);
    reset({
      ...DEFAULT_BANK_VALUES,
      isDefault: isFirstBank,
    });
    setFormMode({ kind: "create" });
  }

  function openEditForm(bank: BankAccount) {
    setSuccessMessage(null);
    setSubmissionError(null);
    reset({
      bankName: bank.bankName,
      accountHolder: bank.accountHolder,
      accountNumber: bank.accountNumber,
      ifsc: bank.ifsc,
      swift: bank.swift,
      branch: bank.branch,
      upiId: bank.upiId,
      isDefault: bank.isDefault,
    });
    setFormMode({ kind: "edit", bank });
  }

  function closeForm() {
    if (busy) {
      return;
    }

    setFormMode(null);
    reset(DEFAULT_BANK_VALUES);
  }

  const submit = createSubmitHandler(
    async (values) => {
      if (!formMode) {
        return;
      }

      const generation = getSessionGeneration();
      setSuccessMessage(null);
      setSubmissionError(null);

      try {
        if (formMode.kind === "create") {
          await createMutation.mutateAsync(values);
        } else {
          await updateMutation.mutateAsync({
            bankId: formMode.bank.id,
            bank: values,
          });
        }

        if (generation !== getSessionGeneration()) {
          return;
        }

        setFormMode(null);
        reset(DEFAULT_BANK_VALUES);
        setSuccessMessage(
          formMode.kind === "create"
            ? "Bank account added."
            : "Bank account updated.",
        );
      } catch (error) {
        if (
          generation !== getSessionGeneration() ||
          isCancelledApiError(error)
        ) {
          return;
        }

        if (isConflictApiError(error)) {
          setSubmissionError(
            "This bank account conflicts with an existing bank record. Check the account number and IFSC.",
          );
          return;
        }

        setSubmissionError(
          handleSettingsMutationError(error, APPROVED_BANK_FIELDS, setError),
        );
      }
    },
    () => {
      setSuccessMessage(null);
      setSubmissionError(null);
    },
  );

  async function handleSetDefault(bank: BankAccount) {
    if (busy || bank.isDefault) {
      return;
    }

    const generation = getSessionGeneration();
    setSuccessMessage(null);
    setSubmissionError(null);
    setActiveDefaultId(bank.id);

    try {
      await setDefaultMutation.mutateAsync(bank.id);

      if (generation !== getSessionGeneration()) {
        return;
      }

      setSuccessMessage(`${bank.bankName} is now the default bank account.`);
    } catch (error) {
      if (generation !== getSessionGeneration() || isCancelledApiError(error)) {
        return;
      }

      setSubmissionError(
        isConflictApiError(error)
          ? "The default bank account could not be changed. Refresh the bank list and try again."
          : getSafeErrorMessage(error),
      );
    } finally {
      if (generation === getSessionGeneration()) {
        setActiveDefaultId(null);
      }
    }
  }

  async function handleConfirmDelete() {
    if (!pendingDeleteBank) {
      return;
    }

    const target = pendingDeleteBank;
    const generation = getSessionGeneration();
    setSuccessMessage(null);
    setSubmissionError(null);

    try {
      await deleteMutation.mutateAsync(target.id);

      if (generation !== getSessionGeneration()) {
        return;
      }

      if (formMode?.kind === "edit" && formMode.bank.id === target.id) {
        setFormMode(null);
        reset(DEFAULT_BANK_VALUES);
      }

      setSuccessMessage("Bank account deleted.");
    } catch (error) {
      if (generation !== getSessionGeneration() || isCancelledApiError(error)) {
        return;
      }

      if (isConflictApiError(error)) {
        setSubmissionError(
          "This bank account cannot be deleted. It may be the default bank account or referenced by issued documents. Make another bank the default, then try again.",
        );
        return;
      }

      setSubmissionError(getSafeErrorMessage(error));
    }
  }

  if (banksQuery.isPending) {
    return (
      <div className="space-y-6">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            Bank Details
          </h2>
          <p className="mt-1 text-support text-muted">
            Bank accounts used for invoice payment instructions.
          </p>
        </div>

        <LoadingState title="Loading bank accounts..." />
      </div>
    );
  }

  if (banksQuery.isError) {
    return (
      <div className="space-y-6">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            Bank Details
          </h2>
          <p className="mt-1 text-support text-muted">
            Bank accounts used for invoice payment instructions.
          </p>
        </div>

        <ErrorState
          title="Unable to load bank accounts"
          description={getSafeErrorMessage(banksQuery.error)}
          onRetry={() => {
            void banksQuery.refetch();
          }}
          retrying={banksQuery.isFetching}
        />
      </div>
    );
  }

  const banks = banksQuery.data.banks;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="settings-section-title" className="ui-section-title">
            Bank Details
          </h2>
          <p className="mt-1 text-support text-muted">
            Bank accounts used for invoice payment instructions.
          </p>
        </div>

        {formMode === null && (
          <Button
            variant="primary"
            disabled={busy}
            onClick={() => openCreateForm(banks.length === 0)}
          >
            Add Bank Account
          </Button>
        )}
      </div>

      <SettingsFeedback
        successMessage={successMessage}
        errorMessage={submissionError}
      />

      {banks.length === 0 && formMode === null ? (
        <EmptyState
          title="No bank accounts configured"
          description="Add a bank account to include payment instructions on invoices."
          actionLabel="Add Bank Account"
          onAction={() => openCreateForm(true)}
          disabled={busy}
        />
      ) : (
        banks.length > 0 && (
          <div className="space-y-3" aria-label="Configured bank accounts">
            {banks.map((bank) => (
              <article
                key={bank.id}
                aria-label={`${bank.bankName} account`}
                className={[
                  "rounded-control border p-4 sm:p-5",
                  bank.isDefault
                    ? "border-primary bg-primary/5"
                    : "border-border bg-surface",
                ].join(" ")}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-ink">
                        {bank.bankName}
                      </h3>

                      {bank.isDefault && (
                        <span className="rounded-control border border-primary/40 bg-surface px-2 py-0.5 text-support font-semibold text-primary">
                          Default
                        </span>
                      )}
                    </div>

                    <p className="text-label text-ink">{bank.accountHolder}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!bank.isDefault && (
                      <Button
                        variant="secondary"
                        loading={
                          setDefaultMutation.isPending &&
                          activeDefaultId === bank.id
                        }
                        loadingText="Updating..."
                        disabled={busy}
                        onClick={() => {
                          void handleSetDefault(bank);
                        }}
                      >
                        Set as Default
                      </Button>
                    )}

                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => openEditForm(bank)}
                    >
                      Edit
                    </Button>

                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => {
                        setSuccessMessage(null);
                        setSubmissionError(null);
                        setPendingDeleteBank(bank);
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>

                <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-border pt-3 text-label sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-support text-muted">Account Number</dt>
                    <dd className="font-medium text-ink">
                      {bank.accountNumber}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-support text-muted">IFSC</dt>
                    <dd className="font-medium text-ink">{bank.ifsc}</dd>
                  </div>

                  <div>
                    <dt className="text-support text-muted">Branch</dt>
                    <dd className="font-medium text-ink">{bank.branch}</dd>
                  </div>

                  {bank.swift && (
                    <div>
                      <dt className="text-support text-muted">SWIFT</dt>
                      <dd className="font-medium text-ink">{bank.swift}</dd>
                    </div>
                  )}

                  {bank.upiId && (
                    <div>
                      <dt className="text-support text-muted">UPI ID</dt>
                      <dd className="font-medium text-ink">{bank.upiId}</dd>
                    </div>
                  )}
                </dl>
              </article>
            ))}
          </div>
        )
      )}

      {formMode !== null && (
        <form
          noValidate
          onSubmit={submit}
          aria-busy={busy}
          className="space-y-6 rounded-control border border-border p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-ink">
              {formMode.kind === "create"
                ? "Add Bank Account"
                : "Edit Bank Account"}
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField
              label="Bank Name"
              required
              error={errors.bankName?.message}
            >
              {(props) => (
                <Input {...register("bankName")} {...props} readOnly={busy} />
              )}
            </FormField>

            <FormField
              label="Account Holder"
              required
              error={errors.accountHolder?.message}
            >
              {(props) => (
                <Input
                  {...register("accountHolder")}
                  {...props}
                  readOnly={busy}
                />
              )}
            </FormField>

            <FormField
              label="Account Number"
              required
              error={errors.accountNumber?.message}
            >
              {(props) => (
                <Input
                  {...register("accountNumber")}
                  {...props}
                  spellCheck={false}
                  readOnly={busy}
                />
              )}
            </FormField>

            <FormField label="IFSC" required error={errors.ifsc?.message}>
              {(props) => (
                <Input
                  {...register("ifsc")}
                  {...props}
                  autoCapitalize="characters"
                  spellCheck={false}
                  readOnly={busy}
                />
              )}
            </FormField>

            <FormField
              label="SWIFT"
              description="If needed for international payments."
              error={errors.swift?.message}
            >
              {(props) => (
                <Input
                  {...register("swift", { setValueAs: emptyToNull })}
                  {...props}
                  autoCapitalize="characters"
                  spellCheck={false}
                  readOnly={busy}
                />
              )}
            </FormField>

            <FormField label="Branch" required error={errors.branch?.message}>
              {(props) => (
                <Input {...register("branch")} {...props} readOnly={busy} />
              )}
            </FormField>

            <FormField
              label="UPI ID"
              description="Optional."
              error={errors.upiId?.message}
            >
              {(props) => (
                <Input
                  {...register("upiId", { setValueAs: emptyToNull })}
                  {...props}
                  readOnly={busy}
                />
              )}
            </FormField>
          </div>

          <Checkbox
            {...register("isDefault")}
            label="Set as default bank account"
            description="Only one bank account can be marked as default."
            disabled={busy}
            error={errors.isDefault?.message}
          />

          <div className="flex flex-wrap justify-end gap-3 border-t border-border pt-4">
            <Button variant="secondary" disabled={busy} onClick={closeForm}>
              Cancel
            </Button>

            <Button
              type="submit"
              loading={
                isProcessing ||
                createMutation.isPending ||
                updateMutation.isPending
              }
              loadingText="Saving..."
              disabled={busy}
            >
              {formMode.kind === "create"
                ? "Save Bank Account"
                : "Update Bank Account"}
            </Button>
          </div>
        </form>
      )}

      <ConfirmDialog
        open={pendingDeleteBank !== null}
        title="Delete bank account"
        message={
          pendingDeleteBank
            ? `Delete ${pendingDeleteBank.bankName} (${pendingDeleteBank.accountNumber})? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete Bank Account"
        variant="destructive"
        loading={deleteMutation.isPending}
        loadingText="Deleting..."
        onConfirm={handleConfirmDelete}
        onClose={() => {
          setPendingDeleteBank(null);
        }}
      />
    </div>
  );
}
