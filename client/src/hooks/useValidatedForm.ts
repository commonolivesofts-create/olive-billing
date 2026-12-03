import { useRef, useState, type BaseSyntheticEvent } from "react";

import {
  useForm,
  type FieldValues,
  type Resolver,
  type UseFormProps,
  type SubmitHandler,
  type SubmitErrorHandler,
} from "react-hook-form";

export type ValidatedFormOptions<TValues extends FieldValues> = Omit<
  UseFormProps<TValues>,
  "resolver" | "mode" | "reValidateMode" | "shouldFocusError"
> & {
  resolver: Resolver<TValues>;
};

export default function useValidatedForm<TValues extends FieldValues>(
  options: ValidatedFormOptions<TValues>,
) {
  const submissionLock = useRef(false);

  const [isProcessing, setIsProcessing] = useState(false);

  const form = useForm<TValues>({
    ...options,
    mode: "onSubmit",
    reValidateMode: "onChange",
    shouldFocusError: true,
  });

  function createSubmitHandler(
    onValid: SubmitHandler<TValues>,
    onInvalid?: SubmitErrorHandler<TValues>,
  ) {
    return async (event?: BaseSyntheticEvent): Promise<void> => {
      event?.preventDefault();

      if (submissionLock.current) {
        return;
      }

      submissionLock.current = true;
      setIsProcessing(true);

      try {
        await form.handleSubmit(onValid, onInvalid)(event);
      } finally {
        submissionLock.current = false;
        setIsProcessing(false);
      }
    };
  }

  return {
    form,
    isProcessing,
    createSubmitHandler,
  };
}
