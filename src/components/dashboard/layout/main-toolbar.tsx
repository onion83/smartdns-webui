import * as React from 'react';
import { useRouter } from 'next/navigation';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import { HintTooltip } from '@/components/common/hint-tooltip';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { authClient } from '@/lib/auth/client';
import { logger } from '@/lib/default-logger';
import { useUser } from '@/hooks/use-user';
import { DarkModeSwitch } from '@/components/common/darkmode-switch';
import { LogoutOutlined, RestartAlt } from '@mui/icons-material';
import { smartdnsServer } from '@/lib/backend/server';
import { useTranslation } from 'react-i18next';

interface MainToolBarProps {
	onRestarted?: () => void;
}

const RESTART_WARNING_KEY = 'restart-warning-dismissed';

const CODE_REF_SX = {
	px: 0.5,
	py: 0.125,
	borderRadius: 0.5,
	bgcolor: 'action.hover',
	fontFamily: 'monospace',
	fontSize: '0.85em',
	whiteSpace: 'nowrap',
} as const;

function renderCodeRefs(text: string): React.ReactNode[] {
	return text.split(/(`[^`]+`)/g).map((part, index) =>
		part.startsWith('`') && part.endsWith('`') ? (
			<Box component="span" key={index} sx={CODE_REF_SX}>
				{part.slice(1, -1)}
			</Box>
		) : (
			part
		),
	);
}

export function MainToolBar({ onRestarted }: MainToolBarProps): React.JSX.Element {
	const { checkSession } = useUser();
	const router = useRouter();
	const { t } = useTranslation();
	const [warningOpen, setWarningOpen] = React.useState(false);
	const [dontRemind, setDontRemind] = React.useState(false);
	const [restartCountdown, setRestartCountdown] = React.useState<number | null>(null);

	const renderReminderLabel = React.useCallback(
		(text: string): React.ReactNode => {
			const marker = t('Reset Layout');
			const index = text.indexOf(marker);
			if (index === -1) {
				return text;
			}
			return (
				<React.Fragment>
					{text.slice(0, index)}
					<RestartAlt sx={{ fontSize: '1em', verticalAlign: 'middle', mx: 0.25 }} aria-hidden />
					{text.slice(index)}
				</React.Fragment>
			);
		},
		[t],
	);

	const handleSignOut = React.useCallback(async (): Promise<void> => {
		try {
			const { error } = await authClient.signOut();

			if (error) {
				logger.error('Sign out error', error);
				return;
			}

			await checkSession?.();

			router.refresh();
		} catch (error) {
			logger.error('Sign out error', error);
		}
	}, [checkSession, router]);

	const handleRestart = React.useCallback(async (): Promise<void> => {
		try {
			const { error } = await smartdnsServer.RestartServer();
			if (error) {
				logger.error('Restart server error', error);
				return;
			}
			onRestarted?.();
		} catch (error) {
			logger.error('Restart server error', error);
		}
	}, [onRestarted]);

	React.useEffect(() => {
		if (restartCountdown === null) {
			return;
		}
		if (restartCountdown <= 0) {
			router.replace('/auth/sign-in');
			return;
		}
		const timer = window.setTimeout(() => {
			setRestartCountdown((current) => (current === null ? null : current - 1));
		}, 1000);
		return () => window.clearTimeout(timer);
	}, [restartCountdown, router]);

	const handleCloseWarning = React.useCallback((): void => {
		setWarningOpen(false);
		setDontRemind(false);
		setRestartCountdown(null);
	}, []);

	const handleRestartClick = React.useCallback((): void => {
		if (window.localStorage.getItem(RESTART_WARNING_KEY) === 'true') {
			void handleRestart();
			return;
		}
		setDontRemind(false);
		setWarningOpen(true);
	}, [handleRestart]);

	const handleConfirmRestart = React.useCallback((): void => {
		if (dontRemind) {
			window.localStorage.setItem(RESTART_WARNING_KEY, 'true');
		}
		void handleRestart();
		setRestartCountdown(3);
	}, [dontRemind, handleRestart]);

	return (
		<React.Fragment>
			<Stack direction='row' spacing={2} sx={{ alignItems: 'center' }}>
				<Box sx={{ flexShrink: 0 }}>
					<DarkModeSwitch />
				</Box>
				<HintTooltip title={t('Restart Server')}>
					<IconButton onClick={handleRestartClick} sx={{ flexShrink: 0 }}>
						<RestartAlt />
					</IconButton>
				</HintTooltip>
				<HintTooltip title={t('Sign out')}>
					<IconButton
						onClick={async (): Promise<void> => {
							await handleSignOut();
						}}
						sx={{ flexShrink: 0 }}
					>
						<LogoutOutlined />
					</IconButton>
				</HintTooltip>
			</Stack>
			<Dialog open={warningOpen} onClose={handleCloseWarning} maxWidth="sm" fullWidth>
				<DialogTitle>{t('Restart Server')}</DialogTitle>
				<DialogContent>
					<Stack spacing={2}>
						<Alert severity="warning" sx={{ color: 'error.main' }}>
							<Typography variant="body1" sx={{ fontWeight: 700 }}>
								{t('Restart server warning')}
							</Typography>
						</Alert>
						<Stack spacing={1}>
							<Typography variant="body2">{renderCodeRefs(t('Restart warning docker'))}</Typography>
							<Typography variant="body2">{renderCodeRefs(t('Restart warning systemd'))}</Typography>
							<Typography variant="body2">{renderCodeRefs(t('Restart warning openrc'))}</Typography>
						</Stack>
						<FormControlLabel
							control={
								<Checkbox
									checked={dontRemind}
									onChange={(_event, checked) => setDontRemind(checked)}
								/>
							}
						label={renderReminderLabel(t("Don't remind again"))}
					/>
					</Stack>
				</DialogContent>
				<DialogActions>
					{restartCountdown === null ? null : (
						<Alert
							role="alert"
							severity="warning"
							sx={{
								flex: 1,
								minWidth: 0,
								'& .MuiAlert-message': {
									width: '100%',
									textAlign: 'center',
								},
							}}
						>
							{t('Redirecting to home in {{seconds}} seconds.', { seconds: restartCountdown })}
						</Alert>
					)}
					<Button onClick={handleCloseWarning}>{t('Cancel')}</Button>
					<Button onClick={handleConfirmRestart} variant="contained" color="error" disabled={restartCountdown !== null}>
						{t('Confirm Restart')}
					</Button>
				</DialogActions>
			</Dialog>
		</React.Fragment>
	);
}
