'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import FormHelperText from '@mui/material/FormHelperText';
import InputLabel from '@mui/material/InputLabel';
import OutlinedInput from '@mui/material/OutlinedInput';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import { useTranslation } from 'react-i18next';
import { Controller, useForm } from 'react-hook-form';
import { z as zod } from 'zod';
import Cookies from 'js-cookie';

import { authClient } from '@/lib/auth/client';
import { useUser } from '@/hooks/use-user';
import { Logo } from '../core/logo';
import { type Settings, smartdnsServer } from '@/lib/backend/server';
import { VisibilityOutlined, VisibilityOffOutlined } from '@mui/icons-material';

const schema = zod.object({
  username: zod.string().min(1, { message: 'Username is required.' }),
  password: zod.string().min(1, { message: 'Password is required.' }),
});

type Values = zod.infer<typeof schema>;

const COOKIE_KEY_USERNAME = 'smartdns_remember_user';
// Legacy cookie that stored the plaintext password. Never write it again;
// remove it wherever it may still exist. Password remembering belongs to
// the browser's password manager (see autoComplete below), not a JS cookie.
const LEGACY_COOKIE_KEY_PASSWORD = 'smartdns_remember_pass';
const COOKIE_MAX_AGE_DAYS = 365;

async function setupUserSettings(settings: Settings): Promise<void> {
  const user = await authClient.getUser();
  if (user.data && settings) {
    if (settings?.enable_terminal !== 'true') {
      user.data.sideNavVisibility.set('term', false);
    }

    authClient.saveUserSettings();
  }
}

export function SignInForm(): React.JSX.Element {
  const { t } = useTranslation();
  const router = useRouter();
  const { checkSession } = useUser();
  const [showPassword, setShowPassword] = React.useState<boolean>();
  const [isPending, setIsPending] = React.useState<boolean>(false);
  const [rememberMe, setRememberMe] = React.useState<boolean>(false);
  const {
    control,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<Values>({
    defaultValues: { username: '', password: '' },
    resolver: zodResolver(schema),
  });

  // Load the remembered username on mount; purge any legacy password cookie.
  React.useEffect(() => {
    Cookies.remove(LEGACY_COOKIE_KEY_PASSWORD);
    const savedUser = Cookies.get(COOKIE_KEY_USERNAME);
    if (savedUser) {
      setRememberMe(true);
      reset({ username: savedUser, password: '' });
    }
  }, [reset]);

  const onSubmit = React.useCallback(
    async (values: Values): Promise<void> => {
      setIsPending(true);

      const { error } = await authClient.signInWithPassword(values);

      if (error) {
        setError('root', { type: 'server', message: t(smartdnsServer.getErrorMessage(error)) });
        setIsPending(false);
        return;
      }

      // Remember only the username, and only after a successful sign-in.
      Cookies.remove(LEGACY_COOKIE_KEY_PASSWORD);
      if (rememberMe) {
        Cookies.set(COOKIE_KEY_USERNAME, values.username, { expires: COOKIE_MAX_AGE_DAYS, sameSite: 'lax' });
      } else {
        Cookies.remove(COOKIE_KEY_USERNAME);
      }

      await smartdnsServer.GetSettings().then(async (settings) => {
        if (settings.data) {
          await setupUserSettings(settings.data);
        }

        if (settings.error) {
          setError('root', { type: 'server', message: t(smartdnsServer.getErrorMessage(settings.error)) });
          setIsPending(false);
        }
      }).catch((_error: unknown) => {
        // NOOP
      });

      // Refresh the auth state
      await checkSession?.();

      // UserProvider, for this case, will not refresh the router
      // After refresh, GuestGuard will handle the redirect
      router.refresh();
    },
    [t, checkSession, router, setError, rememberMe]
  );

  return (
    <Stack spacing={4}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Logo color="light" height={80} width={80} />
        <Stack spacing={1}>
          <Typography variant="h4">{t('Sign in')}</Typography>
          <Typography color="text.secondary" variant="body2">
            {t('Sign in smartdns dashboard.')}
          </Typography>
        </Stack>
      </Stack>
      <form onSubmit={handleSubmit(onSubmit)}>
        <Stack spacing={2}>
          <Controller
            control={control}
            name="username"
            render={({ field }) => (
              <FormControl error={Boolean(errors.username)}>
                <InputLabel>{t('Username')}</InputLabel>
                <OutlinedInput {...field} autoComplete="username" label={t('Username')} type="text" />
                {errors.username ? <FormHelperText>{t(errors.username.message ?? '')}</FormHelperText> : null}
              </FormControl>
            )}
          />
          <Controller
            control={control}
            name="password"
            render={({ field }) => (
              <FormControl error={Boolean(errors.password)}>
                <InputLabel>{t('Password')}</InputLabel>
                <OutlinedInput
                  {...field}
                  endAdornment={
                    showPassword ? (
                      <VisibilityOutlined
                        cursor="pointer"
                        onClick={(): void => {
                          setShowPassword(false);
                        }}
                      />
                    ) : (
                      <VisibilityOffOutlined
                        cursor="pointer"
                        onClick={(): void => {
                          setShowPassword(true);
                        }}
                      />
                    )
                  }
                  autoComplete="current-password"
                  label={t('Password')}
                  type={showPassword ? 'text' : 'password'}
                />
                {errors.password ? <FormHelperText>{t(errors.password.message ?? '')}</FormHelperText> : null}
              </FormControl>
            )}
          />
          <Stack direction="row" alignItems="center">
            <Button disabled={isPending} type="submit" variant="contained" sx={{ flex: '0 0 61.8%' }}>
              {t('Sign in')}
            </Button>
            <FormControlLabel
              control={
                <Switch
                  checked={rememberMe}
                  onChange={(_event: React.ChangeEvent<HTMLInputElement>, checked: boolean): void => {
                    setRememberMe(checked);
                    if (!checked) {
                      Cookies.remove(COOKIE_KEY_USERNAME);
                      Cookies.remove(LEGACY_COOKIE_KEY_PASSWORD);
                    }
                  }}
                  size="small"
                />
              }
              label={t('Remember me')}
              sx={{ flex: '0 0 38.2%', ml: 1, justifyContent: 'center' }}
            />
          </Stack>
          {errors.root ? <Alert severity="error">{t(errors.root.message ?? '')}</Alert> : null}
        </Stack>
      </form>
    </Stack>
  );
}
