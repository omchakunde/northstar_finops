import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const globalForDb = globalThis as unknown as {
  __northstarDb?: DatabaseSync;
  __northstarSeeded?: boolean;
};

export function genToken(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}

export function getDbPath(): string {
  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  return path.join(dataDir, "northstar.db");
}

export function getDb(): DatabaseSync {
  if (!globalForDb.__northstarDb) {
    const db = new DatabaseSync(getDbPath());
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    initSchema(db);
    globalForDb.__northstarDb = db;
  }
  return globalForDb.__northstarDb;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS workspaces (
      token TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      enable_currency_conversion INTEGER NOT NULL DEFAULT 1,
      include_current_day_costs INTEGER NOT NULL DEFAULT 1,
      exchange_rate_date TEXT NOT NULL DEFAULT '2026-12-01',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      token TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL DEFAULT 'Owner',
      default_dashboard_token TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS teams (
      token TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT DEFAULT '',
      default_dashboard_token TEXT,
      workspace_tokens_json TEXT NOT NULL DEFAULT '[]',
      user_tokens_json TEXT NOT NULL DEFAULT '[]',
      managed_account_tokens_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS folders (
      token TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'cost_report',
      parent_folder_token TEXT,
      workspace_token TEXT NOT NULL,
      saved_filter_tokens_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS integrations (
      token TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      account_identifier TEXT NOT NULL,
      account_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'connected',
      workspace_tokens_json TEXT NOT NULL DEFAULT '[]',
      managed_account_tokens_json TEXT NOT NULL DEFAULT '[]',
      enriched_by_json TEXT NOT NULL DEFAULT '[]',
      config_json TEXT NOT NULL DEFAULT '{}',
      last_updated TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_costs_uploads (
      token TEXT PRIMARY KEY,
      integration_token TEXT NOT NULL,
      filename TEXT NOT NULL,
      row_count INTEGER NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cost_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_token TEXT NOT NULL,
      integration_token TEXT NOT NULL,
      upload_token TEXT,
      accrued_at TEXT NOT NULL,
      amount REAL NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      usage_amount REAL NOT NULL DEFAULT 0,
      usage_unit TEXT NOT NULL DEFAULT 'Hours',
      provider TEXT NOT NULL,
      billing_account_id TEXT NOT NULL,
      account_id TEXT NOT NULL,
      service TEXT NOT NULL,
      region TEXT NOT NULL,
      resource_id TEXT NOT NULL,
      resource_name TEXT NOT NULL,
      cost_category TEXT NOT NULL,
      cost_subcategory TEXT NOT NULL,
      charge_type TEXT NOT NULL DEFAULT 'Usage',
      marketplace INTEGER NOT NULL DEFAULT 0,
      tags_json TEXT NOT NULL DEFAULT '{}'
    );

    CREATE INDEX IF NOT EXISTS idx_cost_records_ws_date ON cost_records(workspace_token, accrued_at);
    CREATE INDEX IF NOT EXISTS idx_cost_records_provider_service ON cost_records(workspace_token, provider, service);

    CREATE TABLE IF NOT EXISTS resources (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      uuid TEXT NOT NULL,
      type TEXT NOT NULL,
      label TEXT NOT NULL,
      provider TEXT NOT NULL,
      account_id TEXT NOT NULL,
      billing_account_id TEXT NOT NULL,
      region TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      tags_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cost_reports (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      folder_token TEXT,
      title TEXT NOT NULL,
      filter TEXT NOT NULL DEFAULT '',
      groupings TEXT NOT NULL DEFAULT 'provider,service',
      settings_json TEXT NOT NULL DEFAULT '{"include_credits":true,"include_refunds":true,"include_discounts":true,"include_tax":true,"amortize":true,"unallocated":false}',
      chart_type TEXT NOT NULL DEFAULT 'bar',
      date_bin TEXT NOT NULL DEFAULT 'month',
      date_interval TEXT NOT NULL DEFAULT 'last_3_months',
      start_date TEXT,
      end_date TEXT,
      previous_period_start_date TEXT,
      previous_period_end_date TEXT,
      saved_filter_tokens_json TEXT NOT NULL DEFAULT '[]',
      business_metric_tokens_json TEXT NOT NULL DEFAULT '[]',
      custom_calculation_tokens_json TEXT NOT NULL DEFAULT '[]',
      default_forecast_json TEXT,
      chart_settings_json TEXT NOT NULL DEFAULT '{"x_axis_dimension":["date"],"y_axis_dimension":"cost"}',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dashboards (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      folder_token TEXT,
      title TEXT NOT NULL,
      date_bin TEXT NOT NULL DEFAULT 'month',
      date_interval TEXT NOT NULL DEFAULT 'last_3_months',
      start_date TEXT,
      end_date TEXT,
      saved_filter_tokens_json TEXT NOT NULL DEFAULT '[]',
      widgets_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_filters (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      filter TEXT NOT NULL,
      created_by_token TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS virtual_tag_configs (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      key TEXT NOT NULL,
      overridable INTEGER NOT NULL DEFAULT 0,
      hidden INTEGER NOT NULL DEFAULT 0,
      preferred INTEGER NOT NULL DEFAULT 0,
      backfill_until TEXT NOT NULL DEFAULT '2026-01-01',
      collapsed_tag_keys_json TEXT NOT NULL DEFAULT '[]',
      values_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'completed',
      created_by_token TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budgets (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'cost',
      unit TEXT,
      cost_report_token TEXT,
      period_cadence TEXT NOT NULL DEFAULT 'monthly',
      periods_json TEXT NOT NULL DEFAULT '[]',
      child_budget_tokens_json TEXT NOT NULL DEFAULT '[]',
      created_by_token TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS budget_alerts (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      budget_tokens_json TEXT NOT NULL DEFAULT '[]',
      threshold INTEGER NOT NULL DEFAULT 80,
      duration_in_days INTEGER NOT NULL DEFAULT 30,
      email_recipients_json TEXT NOT NULL DEFAULT '[]',
      slack_channels_json TEXT NOT NULL DEFAULT '[]',
      teams_channels_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS anomaly_alerts (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      cost_report_token TEXT NOT NULL,
      alerted_at TEXT NOT NULL,
      category TEXT NOT NULL,
      provider TEXT NOT NULL,
      service TEXT NOT NULL,
      amount REAL NOT NULL,
      previous_amount REAL NOT NULL,
      seven_day_average REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      feedback TEXT DEFAULT '',
      resources_json TEXT NOT NULL DEFAULT '[]',
      resource_tokens_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cost_alerts (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      interval TEXT NOT NULL DEFAULT 'day',
      threshold REAL NOT NULL DEFAULT 15,
      unit_type TEXT NOT NULL DEFAULT 'percentage',
      minimum_threshold REAL DEFAULT 50,
      report_tokens_json TEXT NOT NULL DEFAULT '[]',
      email_recipients_json TEXT NOT NULL DEFAULT '[]',
      slack_channels_json TEXT NOT NULL DEFAULT '[]',
      teams_channels_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cost_alert_events (
      token TEXT PRIMARY KEY,
      cost_alert_token TEXT NOT NULL,
      cost_report_token TEXT NOT NULL,
      previous_cost REAL NOT NULL,
      current_cost REAL NOT NULL,
      change_amount REAL NOT NULL,
      change_percentage REAL NOT NULL,
      triggered_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS business_metrics (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      import_type TEXT NOT NULL DEFAULT 'csv',
      integration_token TEXT,
      cost_report_tokens_json TEXT NOT NULL DEFAULT '[]',
      values_json TEXT NOT NULL DEFAULT '[]',
      created_by_token TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS custom_calculations (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      formula_json TEXT NOT NULL DEFAULT '{}',
      filter TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS canvases (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      prompt TEXT NOT NULL,
      data_json TEXT NOT NULL DEFAULT '{"columns":[],"rows":[]}',
      status TEXT NOT NULL DEFAULT 'active',
      last_viewed_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kubernetes_efficiency_reports (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      filter TEXT NOT NULL DEFAULT '',
      groupings TEXT NOT NULL DEFAULT 'namespace',
      date_interval TEXT NOT NULL DEFAULT 'last_30_days',
      date_bucket TEXT NOT NULL DEFAULT 'day',
      aggregated_by TEXT NOT NULL DEFAULT 'amount',
      start_date TEXT,
      end_date TEXT,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS kubernetes_metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_token TEXT NOT NULL,
      accrued_at TEXT NOT NULL,
      cluster_id TEXT NOT NULL,
      namespace TEXT NOT NULL,
      controller TEXT NOT NULL,
      pod TEXT NOT NULL,
      category TEXT NOT NULL,
      labels_json TEXT NOT NULL DEFAULT '{}',
      amount REAL NOT NULL,
      idle_cost REAL NOT NULL,
      cpu_efficiency REAL NOT NULL,
      memory_efficiency REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS financial_commitment_reports (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      filter TEXT NOT NULL DEFAULT '',
      groupings TEXT NOT NULL DEFAULT 'commitment_type,service',
      date_interval TEXT NOT NULL DEFAULT 'last_6_months',
      date_bucket TEXT NOT NULL DEFAULT 'month',
      on_demand_costs_scope TEXT NOT NULL DEFAULT 'discountable',
      start_date TEXT,
      end_date TEXT,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS financial_commitments (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      commitment_type TEXT NOT NULL,
      provider TEXT NOT NULL,
      account_id TEXT NOT NULL,
      service TEXT NOT NULL,
      instance_family TEXT NOT NULL,
      region TEXT NOT NULL,
      term_months INTEGER NOT NULL,
      payment_option TEXT NOT NULL,
      hourly_commitment REAL NOT NULL,
      utilization_pct REAL NOT NULL,
      coverage_pct REAL NOT NULL,
      monthly_savings REAL NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS network_flow_reports (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      filter TEXT NOT NULL DEFAULT '',
      groupings TEXT NOT NULL DEFAULT 'traffic_category,region',
      date_interval TEXT NOT NULL DEFAULT 'last_30_days',
      flow_direction TEXT NOT NULL DEFAULT 'egress',
      flow_weight TEXT NOT NULL DEFAULT 'costs',
      start_date TEXT,
      end_date TEXT,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS network_flow_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_token TEXT NOT NULL,
      accrued_at TEXT NOT NULL,
      provider TEXT NOT NULL,
      account_id TEXT NOT NULL,
      region TEXT NOT NULL,
      traffic_category TEXT NOT NULL,
      peer_region TEXT NOT NULL,
      source_resource TEXT NOT NULL,
      destination_resource TEXT NOT NULL,
      bytes_transferred REAL NOT NULL,
      cost_amount REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resource_reports (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      folder_token TEXT,
      title TEXT NOT NULL,
      filter TEXT NOT NULL DEFAULT '',
      columns_json TEXT NOT NULL DEFAULT '["label","provider","type","account_id","region","monthly_cost"]',
      created_by_token TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recommendations (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
      provider TEXT NOT NULL,
      provider_account_id TEXT NOT NULL,
      service TEXT NOT NULL,
      description TEXT NOT NULL,
      potential_savings REAL NOT NULL,
      currency_code TEXT NOT NULL DEFAULT 'USD',
      currency_symbol TEXT NOT NULL DEFAULT '$',
      resources_affected_count INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'open',
      resources_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS scenario_models (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      priority INTEGER NOT NULL DEFAULT 1,
      provider TEXT NOT NULL,
      service TEXT NOT NULL,
      periods_json TEXT NOT NULL DEFAULT '[]',
      created_by_token TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS segments (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      filter TEXT NOT NULL DEFAULT '',
      parent_segment_token TEXT,
      track_unallocated INTEGER NOT NULL DEFAULT 1,
      priority INTEGER NOT NULL DEFAULT 100,
      report_token TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS annotations (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      report_tokens_json TEXT NOT NULL DEFAULT '[]',
      date TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS llm_token_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_token TEXT NOT NULL,
      accrued_at TEXT NOT NULL,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      feature TEXT NOT NULL,
      team_tag TEXT NOT NULL,
      user_tier TEXT NOT NULL DEFAULT 'enterprise',
      requests INTEGER NOT NULL,
      input_tokens INTEGER NOT NULL,
      output_tokens INTEGER NOT NULL,
      cached_tokens INTEGER NOT NULL,
      cost_amount REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS managed_accounts (
      token TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      contact_email TEXT NOT NULL,
      email_domain TEXT,
      payment_terms_days INTEGER NOT NULL DEFAULT 30,
      billing_rule_tokens_json TEXT NOT NULL DEFAULT '[]',
      msp_billing_profile_token TEXT,
      include_managed_account_integrations INTEGER NOT NULL DEFAULT 1,
      billing_info_json TEXT NOT NULL DEFAULT '{}',
      business_info_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS billing_profiles (
      token TEXT PRIMARY KEY,
      nickname TEXT NOT NULL,
      billing_info_json TEXT NOT NULL DEFAULT '{}',
      business_info_json TEXT NOT NULL DEFAULT '{}',
      banking_info_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS billing_rules (
      token TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'Adjustment',
      provider TEXT DEFAULT '',
      service TEXT DEFAULT '',
      category TEXT DEFAULT '',
      sub_category TEXT DEFAULT '',
      charge_type TEXT DEFAULT '',
      percentage TEXT DEFAULT '0',
      amount REAL DEFAULT 0,
      start_date TEXT,
      end_date TEXT,
      apply_to_all INTEGER NOT NULL DEFAULT 0,
      created_by_token TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invoices (
      token TEXT PRIMARY KEY,
      invoice_number TEXT NOT NULL,
      account_token TEXT NOT NULL,
      account_name TEXT NOT NULL,
      billing_period_start TEXT NOT NULL,
      billing_period_end TEXT NOT NULL,
      total REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      adjustments_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exchange_rates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      base_currency_code TEXT NOT NULL,
      currency_code TEXT NOT NULL,
      rate REAL NOT NULL,
      effective_date TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ingest_tokens (
      token_id TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      enrichment_source_token TEXT,
      description TEXT NOT NULL,
      token_preview TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS access_policies (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      document_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      user_email TEXT NOT NULL,
      action TEXT NOT NULL,
      object_type TEXT NOT NULL,
      object_token TEXT NOT NULL,
      summary TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_threads (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      messages_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS data_import_locks (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      integration_token TEXT NOT NULL,
      locked_until TEXT NOT NULL,
      reason TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'locked',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS enrichment_sources (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      source_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      records_enriched INTEGER NOT NULL DEFAULT 0,
      last_synced_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS report_notifications (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      cost_report_token TEXT NOT NULL,
      frequency TEXT NOT NULL DEFAULT 'weekly',
      change TEXT NOT NULL DEFAULT 'percent',
      recipient_channels_json TEXT NOT NULL DEFAULT '[]',
      user_tokens_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS dashboard_notifications (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      dashboard_token TEXT NOT NULL,
      frequency TEXT NOT NULL DEFAULT 'weekly',
      recipient_channels_json TEXT NOT NULL DEFAULT '[]',
      user_tokens_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS access_grants (
      token TEXT PRIMARY KEY,
      resource_token TEXT NOT NULL,
      team_token TEXT NOT NULL,
      access TEXT NOT NULL DEFAULT 'allowed',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS recommendation_views (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      title TEXT NOT NULL,
      providers_json TEXT NOT NULL DEFAULT '[]',
      regions_json TEXT NOT NULL DEFAULT '[]',
      tag_filters_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS report_forecasts (
      token TEXT PRIMARY KEY,
      cost_report_token TEXT NOT NULL,
      horizon_months INTEGER NOT NULL DEFAULT 6,
      methodology TEXT NOT NULL DEFAULT 'linear_trend',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS data_exports (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      export_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'completed',
      row_count INTEGER NOT NULL DEFAULT 0,
      download_url TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_feedback (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      message TEXT NOT NULL,
      created_by_email TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sso_connections (
      token TEXT PRIMARY KEY,
      managed_account_token TEXT NOT NULL,
      provider_type TEXT NOT NULL DEFAULT 'saml',
      idp_metadata_url TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      sso_url TEXT NOT NULL,
      certificate_fingerprint TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'configured',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS webhook_configs (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      name TEXT NOT NULL,
      channel_type TEXT NOT NULL DEFAULT 'slack',
      webhook_url TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1,
      last_status TEXT DEFAULT 'ready',
      last_tested_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS provider_credentials (
      token TEXT PRIMARY KEY,
      workspace_token TEXT NOT NULL,
      provider TEXT NOT NULL,
      label TEXT NOT NULL,
      endpoint_url TEXT DEFAULT '',
      api_key_encrypted TEXT DEFAULT '',
      last_sync_at TEXT,
      last_sync_status TEXT DEFAULT 'configured',
      last_rows_imported INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}

export function logAudit(
  workspaceToken: string,
  action: string,
  objectType: string,
  objectToken: string,
  summary: string,
  metadata: Record<string, unknown> = {},
  userEmail = "admin@acme-software.io"
): void {
  const db = getDb();
  const token = genToken("adt_lg");
  db.prepare(
    `INSERT INTO audit_logs (token, workspace_token, user_email, action, object_type, object_token, summary, metadata_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    token,
    workspaceToken,
    userEmail,
    action,
    objectType,
    objectToken,
    summary,
    JSON.stringify(metadata),
    new Date().toISOString()
  );
}
