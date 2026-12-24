
export type ServerError = string | AuthorError | Error | null;
export interface FetchResponse<T> {
    error?: ServerError;
    data?: T | null;
}

export type Settings = Record<string, unknown>;

export class AuthorError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "AuthorError";
    }
}

interface ErrorResponse {
    error: string;
}

class DataServer {

    private signOut = async (): Promise<{ error?: string }> => { return {}; };

    setSignOut(signOut: () => Promise<{ error?: string }>): void {
        this.signOut = signOut;
    }

    getErrorMessage(error: string | ErrorResponse | Error): string {
        try {
            if (typeof error === 'string') {
                return error;
            }

            if (error instanceof Error) {
                return error.message;
            }

            return error.error;
        } catch {
            return 'Something went wrong';
        }
    }

    async fetch<T>(path: string, method: string, headers: HeadersInit, bodyData?: unknown, noSignOut = false, signal?: AbortSignal): Promise<FetchResponse<T>> {
        const controller = new AbortController();
        const abort = (): void => controller.abort(signal?.reason);
        if (signal?.aborted) abort();
        else signal?.addEventListener('abort', abort, { once: true });
        const timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), 45000);
        try {
            const requestSignal = controller.signal;
            let response;
            const bodyless = method === 'GET' || method === 'HEAD' || method === 'OPTIONS' || bodyData === undefined;
            if (bodyless) {
                response = await fetch(path, {
                    method,
                    headers: {
                        'Content-Type': 'application/json',
                        ...headers,
                    },
                    credentials: 'include',
                    signal: requestSignal,
                });
            } else {
                response = await fetch(path, {
                    method,
                    headers: {
                        'Content-Type': 'application/json',
                        ...headers,
                    },
                    body: JSON.stringify(bodyData),
                    credentials: 'include',
                    signal: requestSignal,
                });
            }

            if (!response.ok) {
                const contentType = response.headers.get('Content-Type');
                let error: string | ErrorResponse | Error;
                if (contentType?.includes('application/json')) {
                    error = await response.json() as string | ErrorResponse | Error;
                } else {
                    error = await response.text();
                }

                if (response.status === 401 && !noSignOut) {
                    await this.signOut();
                    return { error: new AuthorError(this.getErrorMessage(error)) };
                }
                return { error: this.getErrorMessage(error) };
            }

            if (response.status === 204) {
                return {};
            }

            return { data: await response.json() as T };
        } catch (error) {
            return { error: error as ServerError };
        } finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
        }
    }
}

export interface TopDomainsResponse {
    domain_top_list: TopDomains[];
}

export interface DomainGroupQueryCountResponse {
    domain_group_query_count: DomainGroupQueryCount[];
}

export interface DomainTypeQueryCountResponse {
    domain_type_query_count: DomainTypeQueryCount[];
}

export interface TopClientsResponse {
    client_top_list: TopClients[];
}

export interface Mertrics {
    cache_hit_rate: number
    cache_number: number,
    avg_query_time: number,
    block_query_count: number,
    total_query_count: number,
    cache_memory_size: number,
    is_metrics_suspended: boolean,
    [key: string]: number | string | boolean,
}

export interface OverViewStats {
    server_name: string,
    db_size: number,
    startup_timestamp: number,
    [key: string]: number | string,
}

export interface TopClients {
    client_ip: string,
    query_count: number,
    timestamp_start: number,
    timestamp_end: number,
}

export interface TopDomains {
    domain: string,
    query_count: number,
    timestamp_start: number,
    timestamp_end: number,
}

export interface DomainGroupQueryCount {
    group: string,
    query_count: number,
}

export interface DomainTypeQueryCount {
    domain_type: number,
    query_count: number,
}

export interface LoginToken {
    token: string,
    token_type: string,
    expires_in: string,
}

export interface ServerVersion {
    smartdns: string,
    smartdns_ui: string,
}

export interface DomainList {
    id: number,
    client: string,
    domain: string,
    domain_group: string,
    domain_type: number,
    is_blocked: boolean,
    ping_time: false,
    query_time: number,
    reply_code: number,
    timestamp: number,
}

export interface ClientList {
    id: number,
    client_ip: string,
    mac: string,
    hostname: string,
    last_query_timestamp: number,
}

export interface ClientListResponse {
    client_list: ClientList[];
    total_count: number;
}

export interface CacheNumber {
    cache_number: number;
}

export interface QueryLogs {
    domain_list: DomainList[];
    total_page: number;
    total_count: number;
}

export interface QueryLogsParams {
    id?: number;
    order?: string;
    page_num?: number;
    page_size?: number;
    domain?: string;
    domain_filter_mode?: string;
    domain_type?: number;
    domain_type_filter_mode?: string;
    client?: string;
    domain_group?: string;
    domain_group_filter_mode?: string;
    reply_code?: number;
    timestamp_before?: number;
    timestamp_after?: number;
    is_blocked?: boolean;
    is_cached?: boolean;
    cursor?: number;
    cursor_direction?: string;
    total_count?: number;
    [key: string]: unknown;
}

export interface QueryClientsParams {
    id?: number;
    order?: string;
    page_num?: number;
    page_size?: number;
    client_ip?: string;
    mac?: string;
    hostname?: string;
    timestamp_before?: number;
    timestamp_after?: number;
    cursor?: number;
    cursor_direction?: string;
    total_count?: number;
    [key: string]: unknown;
}

export interface HourlyQueryCount {
    hour: string;
    query_count: number;
}

export interface HourlyQueryCountResponse {
    hourly_query_count: HourlyQueryCount[];
    query_timestamp: number;
}

export interface QueryLatencySeries {
    group: string;
    median_latency: (number | null)[];
    query_count: (number | null)[];
}

export interface HourlyQueryLatencyResponse {
    hours: string[];
    series: QueryLatencySeries[];
    query_timestamp: number;
}

export interface ReplyCodeSeries {
    reply_code: number;
    counts: number[];
}

export interface HourlyReplyCodeStatsResponse {
    hours: string[];
    series: ReplyCodeSeries[];
    query_timestamp: number;
}

export interface DailyQueryCount {
    day: string;
    query_count: number;
}

export interface DailyQueryCountResponse {
    daily_query_count: DailyQueryCount[];
    query_timestamp: number;
}

export interface CachedDomainInfo {
    id: number;
    domain: string;
    qtype: number;
    cached_time: number;
    ttl_remaining: number;
}

export interface CacheDomainsResponse {
    domains: CachedDomainInfo[];
}

export interface LogLevel {
    log_level: string;
}

export interface WhoIS {
    domain: string;
    city: string;
    address: string;
    country: string;
    organization: string;
    registrar: string;
}

export interface ConfigFileData {
    path: string;
    content: string;
}

export interface ConfigValidateResult {
    valid: boolean;
    message: string;
}

export interface ConfFileInfo {
    name: string;
    path: string;
    type: "main" | "sub";
}

export interface ConfFilesResponse {
    conf_files: ConfFileInfo[];
}

export interface GeositeFileInfo {
    name: string;
    path: string;
    source: "local" | "remote";
    url?: string;
    cache_path?: string;
}

export interface GeositeFileContent {
    tag: string;
    path: string;
    content: string;
    file_info?: {
        path: string;
        size: number;
        modified: string;
    };
}

export interface GeositeDbInfo {
    configured: boolean;
    path: string;
    url?: string;
    is_url: number;
    modified: string;
    size: number;
    group_count: number;
    rule_count: number;
    total_groups: number;
    total_rules: number;
    memory_rss: number;
    diff_algo: string;
}

export interface GeositeListResponse {
    geosite_files: GeositeFileInfo[];
    geosite_db?: GeositeDbInfo | null;
}

export interface GeositeDownloadResponse {
    message: string;
    updated?: boolean;
    file?: GeositeFileInfo;
}

export interface DatabaseInfo {
    db_path: string;
    db_size: number;
    record_count: number;
    settings_db_path: string;
    settings_db_size: number;
    settings_record_count: number;
}

export interface DatabaseBackupResult {
    file_path: string;
    file_size: number;
    log_path: string;
    log_size: number;
    settings_path: string;
    settings_size: number;
}

export interface DatabaseBackupFile {
    file_name: string;
    file_size: number;
}

export interface DatabaseBackupListResponse {
    backups: DatabaseBackupFile[];
}

export interface DatabaseCleanupResult {
    deleted_total_count: number;
    deleted_domain_count: number;
    deleted_hourly_count: number;
    deleted_daily_count: number;
}

export interface DatabaseCheckResult {
    log_path: string;
    log_status: string;
    settings_path: string;
    settings_status: string;
}

export interface DatabaseVacuumResult {
    size_before: number;
    size_after: number;
    reclaimed: number;
}

export interface DatabaseRecalculateResult {
    total_query_count: number;
    blocked_query_count: number;
    failed_query_count: number;
    hourly_bucket_count: number;
    daily_bucket_count: number;
    top_domain_count: number;
    top_client_count: number;
}

export interface DnsServerQueryResult {
    server: string;
    rcode: string;
    rcode_num: number;
    cname: string;
    ips: string;
    ip_count: number;
    rdata: string;
    ttl: number;
    ping_ms: number;
}

export interface DomainRuleCacheResult {
    hit: number;
    ttl: number;
    speed: number;
    ips: string;
    cname: string;
    rcode: number;
    from_group: string;
}

export interface IpPingResult {
    ip: string;
    addr_type: number;
    ping_time: number;
    ping_ms: number;
    is_timeout: number;
}

export interface RuleTraceEvent {
    stage: string;
    action: string;
    rule_name: string;
    matched: string;
    detail: string;
    role: "match" | "decision" | "modifier" | "terminal" | "server" | "answer" | "post" | "unknown";
    role_num: number;
    parent: number;
    state: "unknown" | "answered" | "error" | "timeout" | "cancelled";
    terminate: boolean;
}

export interface DomainResolveChain {
    domain: string;
    rule_name: string;
    matched_pattern: string;
    action: string;
    address: string;
    group_name: string;
    server_num: number;
    servers: string[];
    query_results: DnsServerQueryResult[];
    cache_result: DomainRuleCacheResult;
    ping_results: IpPingResult[];
    speed_check_enabled: number;
    response_mode: string;
    final_rcode: string;
    final_rcode_num: number;
    final_ips: string;
    final_cname: string;
    final_from: string;
    final_ttl: number;
    soa_ttl: number;
    soa_minimum: number;
    final_ping_ms: number;
    query_qtype: number;
    final_data: string;
    trace_id?: number;
    trace_events?: RuleTraceEvent[];
}

export interface UpStreamServers {
    host: string;
    ip: string;
    port: number;
    query_success_rate: number;
    server_type: string;
    avg_time: number;
    status: string;
    security: string;
    total_query_count: number;
    total_query_recv_count: number;
    total_query_success: number;
}

export interface UpStreamServersResponse {
    upstream_server_list: UpStreamServers[];
}

class SmartDNSAPI {
    private server: DataServer;

    constructor() {
        this.server = new DataServer();
    }

    setSignOut(signOut: () => Promise<{ error?: string }>): void {
        this.server.setSignOut(signOut);
    }

    getErrorMessage(error: string | ErrorResponse | Error): string {
        return this.server.getErrorMessage(error);
    }

    async UpdatePassword(oldPassword: string, password: string): Promise<{ error?: ServerError }> {
        if (oldPassword === password) {
            return { error: 'New password must be different from old password' };
        }

        const data = await this.server.fetch<null>('/api/auth/password', 'PUT', {}, { "old_password": oldPassword, password });
        return data;
    }

    async Login(username: string, password: string): Promise<{ error?: ServerError, data?: LoginToken | null }> {
        const data = await this.server.fetch<LoginToken>('/api/auth/login', 'POST', {}, { username, password });
        return data;
    }

    async Logout(): Promise<{ error?: ServerError }> {
        return this.server.fetch<null>('/api/auth/logout', 'POST', {}, {}, true);
    }

    async RefreshToken(): Promise<{ error?: ServerError, data?: LoginToken | null }> {
        return this.server.fetch<LoginToken>('/api/auth/refresh', 'POST', {}, {});
    }

    async GetVersion(): Promise<{ error?: ServerError, data?: ServerVersion | null }> {
        const data = await this.server.fetch<ServerVersion>('/api/server/version', 'GET', {}, {});
        return data;
    }

    async GetLogLevel(): Promise<{ error?: ServerError, data?: LogLevel | null }> {
        const data = await this.server.fetch<LogLevel>('/api/log/level', 'GET', {}, {});
        return data;
    }

    async SetLogLevel(level: string): Promise<{ error?: ServerError }> {
        return this.server.fetch<null>('/api/log/level', 'PUT', {}, { "log_level": level });
    }

    async DeleteClientById(id: number): Promise<{ error?: ServerError }> {
        return this.server.fetch<null>(`/api/client/${id}`, 'DELETE', {}, {});
    }

    async DeleteQueryLogById(id: number): Promise<{ error?: ServerError }> {
        return this.server.fetch<null>(`/api/domain/${id}`, 'DELETE', {}, {});
    }

    async FlushCache(): Promise<{ error?: ServerError }> {
        return this.server.fetch<null>('/api/cache/flush', 'PUT', {}, {});
    }

    async GetClients(param: QueryClientsParams): Promise<{ error?: ServerError, data?: ClientListResponse | null }> {
        const searchParams = new URLSearchParams();

        if (param.id) {
            searchParams.append('id', param.id.toString());
        }

        if (param.order) {
            searchParams.append('order', param.order);
        }

        if (param.page_num) {
            searchParams.append('page_num', param.page_num.toString());
        }

        if (param.page_size) {
            searchParams.append('page_size', param.page_size.toString());
        }

        if (param.client_ip) {
            searchParams.append('client_ip', param.client_ip);
        }

        if (param.mac) {
            searchParams.append('mac', param.mac);
        }

        if (param.hostname) {
            searchParams.append('hostname', param.hostname);
        }

        if (param.timestamp_before) {
            searchParams.append('timestamp_before', param.timestamp_before.toString());
        }

        if (param.timestamp_after) {
            searchParams.append('timestamp_after', param.timestamp_after.toString());
        }

        if (param.cursor) {
            searchParams.append('cursor', param.cursor.toString());
        }

        if (param.cursor_direction) {
            searchParams.append('cursor_direction', param.cursor_direction);
        }

        if (param.total_count) {
            searchParams.append('total_count', param.total_count.toString());
        }

        const ret = await this.server.fetch<ClientListResponse>(`/api/client?${searchParams.toString()}`, 'GET', {}, {});
        return ret;
    }

    async GetQueryLogs(param: QueryLogsParams): Promise<{ error?: ServerError, data?: QueryLogs | null }> {

        const searchParams = new URLSearchParams();

        if (param.id) {
            searchParams.append('id', param.id.toString());
        }

        if (param.order) {
            searchParams.append('order', param.order);
        }

        if (param.page_num) {
            searchParams.append('page_num', param.page_num.toString());
        }

        if (param.page_size) {
            searchParams.append('page_size', param.page_size.toString());
        }

        if (param.domain) {
            searchParams.append('domain', param.domain);
        }

        if (param.domain_filter_mode) {
            searchParams.append('domain_filter_mode', param.domain_filter_mode);
        }

        if (param.domain_type) {
            searchParams.append('domain_type', param.domain_type.toString());
        }

        if (param.domain_type_filter_mode) {
            searchParams.append('domain_type_filter_mode', param.domain_type_filter_mode);
        }

        if (param.client) {
            searchParams.append('client', param.client);
        }

        if (param.domain_group) {
            searchParams.append('domain_group', param.domain_group);
        }

        if (param.domain_group_filter_mode) {
            searchParams.append('domain_group_filter_mode', param.domain_group_filter_mode);
        }

        if (param.reply_code) {
            searchParams.append('reply_code', param.reply_code.toString());
        }

        if (param.timestamp_before) {
            searchParams.append('timestamp_before', param.timestamp_before.toString());
        }

        if (param.timestamp_after) {
            searchParams.append('timestamp_after', param.timestamp_after.toString());
        }

        if (param.is_blocked) {
            searchParams.append('is_blocked', param.is_blocked.toString());
        }

        if (param.is_cached) {
            searchParams.append('is_cached', param.is_cached.toString());
        }

        if (param.cursor) {
            searchParams.append('cursor', param.cursor.toString());
        }

        if (param.cursor_direction) {
            searchParams.append('cursor_direction', param.cursor_direction);
        }

        if (param.total_count) {
            searchParams.append('total_count', param.total_count.toString());
        }

        const ret = await this.server.fetch<QueryLogs>(`/api/domain?${searchParams.toString()}`, 'GET', {}, {});
        return ret;
    }

    async GetUpstreamServers(): Promise<{ error?: ServerError, data?: UpStreamServers[] | null }> {
        const ret = await this.server.fetch<UpStreamServersResponse>('/api/upstream-server', 'GET', {}, {});
        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data.upstream_server_list };
    }

    async GetTopClients(signal?: AbortSignal): Promise<{ error?: ServerError, data?: TopClients[] | null }> {
        const ret = await this.server.fetch<TopClientsResponse>('/api/stats/top/client', 'GET', {}, {}, false, signal);
        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data.client_top_list };
    }

    async GetTopDomains(signal?: AbortSignal): Promise<{ error?: ServerError, data?: TopDomains[] }> {
        const ret = await this.server.fetch<TopDomainsResponse>('/api/stats/top/domain', 'GET', {}, {}, false, signal);
        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data.domain_top_list };
    }

    async GetDomainGroupQueryCount(signal?: AbortSignal): Promise<{ error?: ServerError, data?: DomainGroupQueryCount[] }> {
        const ret = await this.server.fetch<DomainGroupQueryCountResponse>('/api/stats/domain-group-query-count', 'GET', {}, {}, false, signal);
        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data.domain_group_query_count };
    }

    async GetDomainTypeQueryCount(signal?: AbortSignal): Promise<{ error?: ServerError, data?: DomainTypeQueryCount[] }> {
        const ret = await this.server.fetch<DomainTypeQueryCountResponse>('/api/stats/domain-type-query-count', 'GET', {}, {}, false, signal);
        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data.domain_type_query_count };
    }

    async GetSettings(): Promise<{ error?: ServerError, data?: Settings | null }> {
        const ret = await this.server.fetch<Settings>('/api/config/settings', 'GET', {}, {});

        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data };
    }

    async RestartServer(): Promise<{ error?: ServerError }> {
        return await this.server.fetch<null>('/api/service/restart', 'PUT', {}, {});
    }

    async CacheFlush(): Promise<{ error?: ServerError }> {
        return await this.server.fetch<null>('/api/cache/flush', 'PUT', {}, {});
    }

    async CacheCount(): Promise<{ error?: ServerError, data?: CacheNumber | null }> {
        const ret = await this.server.fetch<CacheNumber>('/api/cache/count', 'GET', {}, {});
        return ret;
    }

    async UpdateSettings(settings: Map<string, string>): Promise<{ error?: ServerError }> {
        return this.server.fetch<null>('/api/config/settings', 'PUT', {}, { settings });
    }

    async GetCacheDomains(): Promise<{ error?: ServerError, data?: CachedDomainInfo[] | null }> {
        const ret = await this.server.fetch<CacheDomainsResponse>('/api/cache/domains', 'GET', {}, {});
        if (ret.error) {
            return { error: ret.error };
        }
        return { data: ret.data?.domains };
    }

    async DeleteCacheDomain(domain: string, qtype: number): Promise<{ error?: ServerError }> {
        return this.server.fetch<null>(
            `/api/cache/domains?domain=${encodeURIComponent(domain)}&qtype=${encodeURIComponent(qtype.toString())}`,
            'DELETE',
            {},
        );
    }

    async DeleteCacheDomains(items: Array<{ domain: string; qtype: number }>): Promise<{ error?: ServerError }> {
        return this.server.fetch<null>('/api/cache/domains', 'DELETE', {}, { items });
    }

    async GetOverView(): Promise<{ error?: ServerError, data?: OverViewStats | null }> {
        const ret = await this.server.fetch<OverViewStats>('/api/stats/overview', 'GET', {}, {});
        return ret;
    }

    async GetHourlyQueryCount(pastHours?: number, signal?: AbortSignal): Promise<{ error?: ServerError, data?: HourlyQueryCountResponse | null }> {
        const path = pastHours === undefined
            ? '/api/stats/hourly-query-count'
            : `/api/stats/hourly-query-count?past_hours=${pastHours}`;
        const ret = await this.server.fetch<HourlyQueryCountResponse>(path, 'GET', {}, {}, false, signal);
        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data };
    }

    async GetHourlyReplyCodeStats(signal?: AbortSignal): Promise<{ error?: ServerError, data?: HourlyReplyCodeStatsResponse | null }> {
        const ret = await this.server.fetch<HourlyReplyCodeStatsResponse>('/api/stats/hourly-reply-code-stats', 'GET', {}, {}, false, signal);
        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data };
    }

    async GetHourlyQueryLatency(signal?: AbortSignal): Promise<{ error?: ServerError, data?: HourlyQueryLatencyResponse | null }> {
        const ret = await this.server.fetch<HourlyQueryLatencyResponse>('/api/stats/hourly-query-latency', 'GET', {}, {}, false, signal);
        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data };
    }

    async GetDailyQueryCount(signal?: AbortSignal): Promise<{ error?: ServerError, data?: DailyQueryCountResponse | null }> {
        const ret = await this.server.fetch<DailyQueryCountResponse>('/api/stats/daily-query-count', 'GET', {}, {}, false, signal);
        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data };
    }

    async GetWhois(domain: string): Promise<{ error?: ServerError, data?: WhoIS | null }> {
        const ret = await this.server.fetch<WhoIS>(`/api/whois?domain=${domain}`, 'GET', {}, {});
        return ret;
    }

    async CheckLoginStatus(): Promise<{ error?: ServerError }> {
        return this.server.fetch<null>('/api/auth/check', 'GET', {}, {});
    }

    async GetConfFiles(): Promise<{ error?: ServerError, data?: ConfFileInfo[] | null }> {
        const ret = await this.server.fetch<ConfFilesResponse>('/api/config/conf-files', 'GET', {}, {});
        if (ret.error) {
            return { error: ret.error };
        }
        return { data: ret.data?.conf_files ?? [] };
    }

    async GetConfigFile(path: string): Promise<{ error?: ServerError, data?: ConfigFileData | null }> {
        const ret = await this.server.fetch<ConfigFileData>(`/api/config/file?path=${encodeURIComponent(path)}`, 'GET', {}, {});
        return ret;
    }

    async SaveConfigFile(path: string, content: string): Promise<{ error?: ServerError }> {
        return this.server.fetch<null>(`/api/config/file?path=${encodeURIComponent(path)}`, 'PUT', {}, { content });
    }

    async ValidateConfig(): Promise<{ error?: ServerError, data?: ConfigValidateResult | null }> {
        return this.server.fetch<ConfigValidateResult>('/api/config/validate', 'POST', {}, {});
    }

    async CheckDomainRule(domain: string, clearCache?: boolean, queryAllServers?: boolean, qtype?: string): Promise<{ error?: ServerError, data?: DomainResolveChain | null }> {
        const clearCacheParam = clearCache ? '&clear_cache=1' : '';
        const queryAllParam = queryAllServers ? '&query_all_servers=1' : '';
        const qtypeParam = qtype && qtype !== 'A' ? `&qtype=${encodeURIComponent(qtype)}` : '';
        // Trace is always requested so the execution chain renders inline in the result.
        return this.server.fetch<DomainResolveChain>(`/api/config/check-domain-rule?domain=${encodeURIComponent(domain)}${clearCacheParam}${queryAllParam}${qtypeParam}&trace=1`, 'GET', {}, {});
    }

    async GetGeositeList(): Promise<{ error?: ServerError, data?: GeositeFileInfo[] | null, geosite_db?: GeositeDbInfo | null }> {
        const ret = await this.server.fetch<GeositeListResponse>('/api/config/geosite/list', 'GET', {}, {});
        if (ret.error) {
            return { error: ret.error };
        }

        if (!ret.data) {
            return { error: 'No data' };
        }

        return { data: ret.data.geosite_files, geosite_db: ret.data.geosite_db };
    }

    async GetGeositeFile(tag: string): Promise<{ error?: ServerError, data?: GeositeFileContent | null }> {
        const ret = await this.server.fetch<GeositeFileContent>(`/api/config/geosite/file?tag=${encodeURIComponent(tag)}`, 'GET', {}, {});
        return ret;
    }

    async SaveGeositeFile(tag: string, content: string): Promise<{ error?: ServerError }> {
        const ret = await this.server.fetch<null>(`/api/config/geosite/file?tag=${encodeURIComponent(tag)}`, 'PUT', {}, { content });
        return ret;
    }

    /** Download a single remote geosite file by tag (only works for remote sources) */
    async DownloadGeositeFile(tag: string): Promise<{ error?: ServerError, data?: GeositeDownloadResponse | null }> {
        const ret = await this.server.fetch<GeositeDownloadResponse>(`/api/config/geosite/download?tag=${encodeURIComponent(tag)}`, 'POST', {}, {});
        return ret;
    }

    /** Download all remote geosite files (legacy, kept for compatibility) */
    async DownloadGeositeFiles(): Promise<{ error?: ServerError, data?: GeositeDownloadResponse | null }> {
        const ret = await this.server.fetch<GeositeDownloadResponse>('/api/config/geosite/download', 'POST', {}, {});
        return ret;
    }

    async GetDatabaseInfo(): Promise<{ error?: ServerError, data?: DatabaseInfo | null }> {
        return this.server.fetch<DatabaseInfo>('/api/database/info', 'GET', {}, {});
    }

    async BackupDatabase(): Promise<{ error?: ServerError, data?: DatabaseBackupResult | null }> {
        return this.server.fetch<DatabaseBackupResult>('/api/database/backup', 'POST', {}, {});
    }

    async GetDatabaseBackups(): Promise<{ error?: ServerError, data?: DatabaseBackupFile[] | null }> {
        const ret = await this.server.fetch<DatabaseBackupListResponse>('/api/database/backups', 'GET', {}, {});
        if (ret.error) {
            return { error: ret.error };
        }
        if (!ret.data) {
            return { error: 'No data' };
        }
        return { data: ret.data.backups };
    }

    async DeleteDatabaseBackup(fileName: string): Promise<{ error?: ServerError, data?: null }> {
        return this.server.fetch<null>(`/api/database/backups/${encodeURIComponent(fileName)}`, 'DELETE', {}, {});
    }

    async CleanupDatabase(retentionDays: number): Promise<{ error?: ServerError, data?: DatabaseCleanupResult | null }> {
        return this.server.fetch<DatabaseCleanupResult>('/api/database/cleanup', 'POST', {}, { retention_days: retentionDays });
    }

    async CheckDatabase(): Promise<{ error?: ServerError, data?: DatabaseCheckResult | null }> {
        return this.server.fetch<DatabaseCheckResult>('/api/database/check', 'POST', {}, {});
    }

    async VacuumDatabase(): Promise<{ error?: ServerError, data?: DatabaseVacuumResult | null }> {
        return this.server.fetch<DatabaseVacuumResult>('/api/database/vacuum', 'POST', {}, {});
    }

    async RecalculateDatabaseStatistics(): Promise<{ error?: ServerError, data?: DatabaseRecalculateResult | null }> {
        return this.server.fetch<DatabaseRecalculateResult>('/api/database/recalculate', 'POST', {}, {});
    }
}

export const smartdnsServer = new SmartDNSAPI();
