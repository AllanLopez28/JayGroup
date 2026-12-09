export type SignInFieldErrors = Partial<Record<"email" | "password", string>>;

export type SignInActionState =
  | { status: "idle" }
  | { status: "success"; redirectTo: string }
  | {
      status: "error";
      message?: string;
      fieldErrors?: SignInFieldErrors;
      seq: number;
    };
