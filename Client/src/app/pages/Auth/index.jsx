// Import Dependencies
import { useNavigate, useSearchParams } from "react-router";
import { EnvelopeIcon, LockClosedIcon } from "@heroicons/react/24/outline";
import { yupResolver } from "@hookform/resolvers/yup";
import { useForm } from "react-hook-form";
import { useEffect } from "react";

// Local Imports
import Logo from "assets/appLogo.svg?react";
import { Button, Card, Input, InputErrorMsg, GhostSpinner } from "components/ui";
import { useAuthContext } from "app/contexts/auth/context";
import { schema } from "./schema";
import { Page } from "components/shared/Page";
import { HOME_PATH, REDIRECT_URL_KEY } from "constants/app.constant";

// ----------------------------------------------------------------------

export default function SignIn() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, errorMessage, isAuthenticated, isLoading } = useAuthContext();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated) {
      const redirectUrl = searchParams.get(REDIRECT_URL_KEY) || HOME_PATH;
      navigate(redirectUrl, { replace: true });
    }
  }, [isAuthenticated, navigate, searchParams]);

  const onSubmit = async (data) => {
    // The auth provider publishes the error for the inline message.
    await login(data).catch(() => {});
  };

  return (
    <Page title="Login">
      <main className="min-h-100vh grid w-full grow grid-cols-1 place-items-center">
        <div className="w-full max-w-[26rem] p-4 sm:px-5">
          <div className="text-center">
            <Logo className="mx-auto size-16" />
            <div className="mt-4">
              <h2 className="text-2xl font-semibold text-gray-600 dark:text-dark-100">
                PG Management
              </h2>
              <p className="text-gray-400 dark:text-dark-300">
                Sign in with your registered email
              </p>
            </div>
          </div>
          <Card className="mt-5 rounded-lg p-5 lg:p-7">
            <form onSubmit={handleSubmit(onSubmit)} >
              <div className="space-y-4">
                <Input
                  label="Email"
                  autoComplete="username" placeholder="name@example.com"
                  type="email"
                  prefix={
                    <EnvelopeIcon
                      className="size-5 transition-colors duration-200"
                      strokeWidth="1"
                    />
                  }
                  {...register("email")}
                  error={errors?.email?.message}
                />
                <Input
                  label="Password"
                  autoComplete="current-password" placeholder="Your password"
                  type="password"
                  prefix={
                    <LockClosedIcon
                      className="size-5 transition-colors duration-200"
                      strokeWidth="1"
                    />
                  }
                  {...register("password")}
                  error={errors?.password?.message}
                />
              </div>

              <div className="mt-2">
                <InputErrorMsg
                  when={errorMessage && errorMessage?.message !== ""}
                >
                  {errorMessage?.message}
                </InputErrorMsg>
              </div>

              <Button disabled={isLoading} aria-busy={isLoading} type="submit" className="mt-5 w-full gap-2" color="primary">
                {isLoading && <GhostSpinner variant="soft" className="size-4 border-2" />}
                {isLoading ? "Signing in..." : "Sign in"}
              </Button>
            </form>
          </Card>
          <p className="mt-5 text-center text-sm text-gray-500 dark:text-dark-300">
            Need access? Contact your property administrator.
          </p>
        </div>
      </main>
    </Page>
  );
}
