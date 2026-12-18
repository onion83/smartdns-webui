import { ArticleOutlined, SettingsOutlined, DnsOutlined, type SvgIconComponent, QueryStatsOutlined, EventNoteOutlined, TerminalOutlined, DevicesOutlined, PublicOutlined, StorageOutlined, TroubleshootOutlined } from '@mui/icons-material';

export const navIcons = {
  'QueryStats': QueryStatsOutlined,
  'EventNote': EventNoteOutlined,
  "Dns": DnsOutlined,
  "Devices": DevicesOutlined,
  'Article': ArticleOutlined,
  'Settings': SettingsOutlined,
  'Terminal': TerminalOutlined,
  'Public': PublicOutlined,
  'Storage': StorageOutlined,
  'Troubleshoot': TroubleshootOutlined,
} as Record<string, SvgIconComponent>;
