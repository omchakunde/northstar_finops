import { getDb, genToken } from "./db";

const seededFlag = globalThis as unknown as { __northstarSeeded?: boolean };

function deterministicRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function ensureSeeded(): { workspaceToken: string } {
  const db = getDb();
  if (seededFlag.__northstarSeeded) {
    const existing = db
      .prepare("SELECT token FROM workspaces LIMIT 1")
      .get() as { token: string } | undefined;
    if (existing) return { workspaceToken: existing.token };
  }

  const existingWs = db
    .prepare("SELECT token FROM workspaces ORDER BY created_at ASC LIMIT 1")
    .get() as { token: string } | undefined;
  if (existingWs) {
    seededFlag.__northstarSeeded = true;
    return { workspaceToken: existingWs.token };
  }

  const rand = deterministicRandom(421337);
  const now = "2026-12-20T12:00:00Z";

  const wsMain = "wrkspc_acme_prod01";
  const wsSandbox = "wrkspc_acme_rnd02";

  const userAdmin = "usr_acme_owner01";
  const userFinops = "usr_acme_finops02";
  const userEng = "usr_acme_eng03";

  const teamPlatform = "team_platform01";
  const teamData = "team_data02";
  const teamFinance = "team_finance03";

  const dshExec = "dshbrd_exec_01";
  const dshAi = "dshbrd_ai_02";

  const rptAll = "rprt_all_resources01";
  const rptAwsService = "rprt_aws_service02";
  const rptAiSpend = "rprt_ai_tokenomics03";
  const rptProdEnv = "rprt_prod_env04";

  db.exec("BEGIN");
  try {
    // Workspaces
    const insertWs = db.prepare(
      `INSERT INTO workspaces (token, name, currency, enable_currency_conversion, include_current_day_costs, exchange_rate_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    insertWs.run(wsMain, "Acme Software", "USD", 1, 1, "2026-12-20", "2026-01-15T09:00:00Z");
    insertWs.run(wsSandbox, "Acme R&D Labs", "USD", 1, 1, "2026-12-20", "2026-03-01T09:00:00Z");

    // Users
    const insertUser = db.prepare(
      `INSERT INTO users (token, name, email, role, default_dashboard_token, created_at) VALUES (?, ?, ?, ?, ?, ?)`
    );
    insertUser.run(userAdmin, "Devon Brooks", "devon@acme-software.io", "Owner", null, "2026-01-15T09:00:00Z");
    insertUser.run(userFinops, "Maya Patel", "maya@acme-software.io", "FinOps Manager", dshExec, "2026-02-01T09:00:00Z");
    insertUser.run(userEng, "Liam Chen", "liam@acme-software.io", "Editor", null, "2026-02-10T09:00:00Z");

    // Teams
    const insertTeam = db.prepare(
      `INSERT INTO teams (token, name, description, default_dashboard_token, workspace_tokens_json, user_tokens_json, managed_account_tokens_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertTeam.run(
      teamPlatform,
      "Platform Engineering",
      "Core AWS, EKS, and networking infrastructure owners",
      dshExec,
      JSON.stringify([wsMain, wsSandbox]),
      JSON.stringify([userAdmin, userEng]),
      JSON.stringify([]),
      "2026-01-20T10:00:00Z"
    );
    insertTeam.run(
      teamData,
      "Data & AI",
      "Snowflake, Databricks, and LLM inference workloads",
      dshAi,
      JSON.stringify([wsMain]),
      JSON.stringify([userAdmin, userFinops]),
      JSON.stringify([]),
      "2026-02-05T10:00:00Z"
    );
    insertTeam.run(
      teamFinance,
      "FinOps & Finance",
      "Budgets, commitments, chargeback, and invoicing",
      dshExec,
      JSON.stringify([wsMain]),
      JSON.stringify([userFinops]),
      JSON.stringify([]),
      "2026-02-06T10:00:00Z"
    );

    // Folders
    const fldrCore = "fldr_core_01";
    const fldrAi = "fldr_ai_02";
    const insertFolder = db.prepare(
      `INSERT INTO folders (token, title, type, parent_folder_token, workspace_token, saved_filter_tokens_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertFolder.run(fldrCore, "Executive & Core Infra", "cost_report", null, wsMain, "[]", now, now);
    insertFolder.run(fldrAi, "AI & Tokenomics", "cost_report", null, wsMain, "[]", now, now);

    // Integrations
    const integrations = [
      { token: "intgrtn_aws_prod", provider: "aws", id: "194820471001", name: "AWS Production Org", status: "connected" },
      { token: "intgrtn_aws_stg", provider: "aws", id: "194820471002", name: "AWS Staging & Data", status: "connected" },
      { token: "intgrtn_gcp_main", provider: "gcp", id: "acme-gcp-billing-01", name: "GCP Cloud Billing", status: "connected" },
      { token: "intgrtn_azure_ea", provider: "azure", id: "sub-acme-ea-9921", name: "Azure Enterprise", status: "connected" },
      { token: "intgrtn_k8s_eks", provider: "kubernetes", id: "eks-us-east-1-prod", name: "EKS Production Cluster", status: "connected" },
      { token: "intgrtn_snow_01", provider: "snowflake", id: "ACME_US_EAST_1", name: "Snowflake Enterprise", status: "connected" },
      { token: "intgrtn_ddog_01", provider: "datadog", id: "dd-org-acme", name: "Datadog Observability", status: "connected" },
      { token: "intgrtn_oai_01", provider: "open_ai", id: "org-acme-openai", name: "OpenAI API Org", status: "connected" },
      { token: "intgrtn_ant_01", provider: "anthropic", id: "org-acme-anthropic", name: "Anthropic Console", status: "connected" },
      { token: "intgrtn_mongo_01", provider: "mongo", id: "atlas-acme-prod", name: "MongoDB Atlas", status: "connected" },
    ];
    const insertInt = db.prepare(
      `INSERT INTO integrations (token, provider, account_identifier, account_name, status, workspace_tokens_json, managed_account_tokens_json, enriched_by_json, config_json, last_updated, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const it of integrations) {
      insertInt.run(
        it.token,
        it.provider,
        it.id,
        it.name,
        it.status,
        JSON.stringify([wsMain]),
        "[]",
        it.provider === "open_ai" || it.provider === "anthropic" ? JSON.stringify(["litellm-enrichment"]) : "[]",
        JSON.stringify({ sync_frequency: "hourly", region: "us-east-1" }),
        now,
        "2026-01-16T00:00:00Z"
      );
    }

    // Cost profiles to generate 180 days of daily multi-cloud costs (2026-06-24 .. 2026-12-20)
    const profiles = [
      {
        intToken: "intgrtn_aws_prod",
        provider: "aws",
        billingAccount: "194820471001",
        accountId: "production",
        service: "Amazon Elastic Compute Cloud - Compute",
        region: "us-east-1",
        resourceId: "arn:aws:ec2:us-east-1:194820471001:instance/i-0a91f8e2c1104a11",
        resourceName: "api-gateway-asg-prod",
        category: "Compute",
        subcategory: "EC2 Instances",
        chargeType: "Usage",
        unit: "Hours",
        dailyBase: 2650,
        dailyUsage: 384,
        growth: 0.14,
        tags: { environment: "production", team: "platform", service: "api-core", cost_center: "eng-101" },
      },
      {
        intToken: "intgrtn_aws_prod",
        provider: "aws",
        billingAccount: "194820471001",
        accountId: "production",
        service: "Amazon Elastic Compute Cloud - Compute",
        region: "us-west-2",
        resourceId: "arn:aws:ec2:us-west-2:194820471001:instance/i-0b82c4190a4412cc",
        resourceName: "ml-inference-g5-cluster",
        category: "Compute",
        subcategory: "GPU Instances",
        chargeType: "Usage",
        unit: "Hours",
        dailyBase: 1940,
        dailyUsage: 192,
        growth: 0.32,
        tags: { environment: "production", team: "ai-platform", service: "inference-v2" },
      },
      {
        intToken: "intgrtn_aws_prod",
        provider: "aws",
        billingAccount: "194820471001",
        accountId: "production",
        service: "Amazon Simple Storage Service",
        region: "us-east-1",
        resourceId: "arn:aws:s3:::acme-datalake-curated-prod",
        resourceName: "acme-datalake-curated-prod",
        category: "Storage",
        subcategory: "Standard Storage",
        chargeType: "Usage",
        unit: "GB-Mo",
        dailyBase: 890,
        dailyUsage: 42000,
        growth: 0.22,
        tags: { environment: "production", team: "data-eng", cost_center: "data-204" },
      },
      {
        intToken: "intgrtn_aws_prod",
        provider: "aws",
        billingAccount: "194820471001",
        accountId: "production",
        service: "Amazon Relational Database Service",
        region: "us-east-1",
        resourceId: "arn:aws:rds:us-east-1:194820471001:db:ledger-pg-primary",
        resourceName: "ledger-pg-primary",
        category: "Database",
        subcategory: "PostgreSQL Multi-AZ",
        chargeType: "Usage",
        unit: "Hours",
        dailyBase: 640,
        dailyUsage: 48,
        growth: 0.08,
        tags: { environment: "production", team: "platform", service: "ledger", cost_center: "eng-101" },
      },
      {
        intToken: "intgrtn_aws_prod",
        provider: "aws",
        billingAccount: "194820471001",
        accountId: "production",
        service: "Amazon ElastiCache",
        region: "us-east-1",
        resourceId: "arn:aws:elasticache:us-east-1:194820471001:cluster:session-redis-01",
        resourceName: "session-redis-01",
        category: "Database",
        subcategory: "Redis Cache",
        chargeType: "Usage",
        unit: "Hours",
        dailyBase: 280,
        dailyUsage: 72,
        growth: 0.05,
        tags: { environment: "production", team: "platform" },
      },
      {
        intToken: "intgrtn_aws_prod",
        provider: "aws",
        billingAccount: "194820471001",
        accountId: "production",
        service: "AWS Data Transfer",
        region: "us-east-1",
        resourceId: "arn:aws:ec2:us-east-1:194820471001:natgateway/nat-0827a92bc",
        resourceName: "nat-prod-egress",
        category: "Networking",
        subcategory: "DataTransfer-Out-Bytes",
        chargeType: "Usage",
        unit: "GB",
        dailyBase: 310,
        dailyUsage: 3400,
        growth: 0.11,
        tags: { environment: "production", team: "platform" },
      },
      {
        intToken: "intgrtn_aws_stg",
        provider: "aws",
        billingAccount: "194820471002",
        accountId: "staging",
        service: "Amazon Elastic Compute Cloud - Compute",
        region: "us-east-1",
        resourceId: "arn:aws:ec2:us-east-1:194820471002:instance/i-0f4421a88e0019",
        resourceName: "staging-qa-runner",
        category: "Compute",
        subcategory: "EC2 Instances",
        chargeType: "Usage",
        unit: "Hours",
        dailyBase: 410,
        dailyUsage: 120,
        growth: -0.06,
        tags: { environment: "staging", team: "qa" },
      },
      {
        intToken: "intgrtn_aws_prod",
        provider: "aws",
        billingAccount: "194820471001",
        accountId: "production",
        service: "Amazon Bedrock",
        region: "us-east-1",
        resourceId: "arn:aws:bedrock:us-east-1:194820471001:model/claude-sonnet",
        resourceName: "bedrock-agent-gateway",
        category: "AI & ML",
        subcategory: "Model Inference",
        chargeType: "Usage",
        unit: "Tokens",
        dailyBase: 220,
        dailyUsage: 14000000,
        growth: 0.45,
        tags: { environment: "production", team: "ai-platform" },
      },
      {
        intToken: "intgrtn_gcp_main",
        provider: "gcp",
        billingAccount: "acme-gcp-billing-01",
        accountId: "acme-analytics-prod",
        service: "BigQuery",
        region: "us-central1",
        resourceId: "projects/acme-analytics-prod/datasets/events_v4",
        resourceName: "bigquery-events-v4",
        category: "Analytics",
        subcategory: "Analysis Bytes",
        chargeType: "Usage",
        unit: "TB",
        dailyBase: 520,
        dailyUsage: 83,
        growth: 0.18,
        tags: { environment: "production", team: "data-eng" },
      },
      {
        intToken: "intgrtn_gcp_main",
        provider: "gcp",
        billingAccount: "acme-gcp-billing-01",
        accountId: "acme-analytics-prod",
        service: "Cloud SQL",
        region: "us-central1",
        resourceId: "projects/acme-analytics-prod/instances/reporting-sql",
        resourceName: "reporting-sql",
        category: "Database",
        subcategory: "Cloud SQL Enterprise",
        chargeType: "Usage",
        unit: "Hours",
        dailyBase: 195,
        dailyUsage: 24,
        growth: 0.04,
        tags: { environment: "production", team: "data-eng" },
      },
      {
        intToken: "intgrtn_azure_ea",
        provider: "azure",
        billingAccount: "sub-acme-ea-9921",
        accountId: "acme-enterprise-core",
        service: "Azure Kubernetes Service",
        region: "eastus",
        resourceId: "/subscriptions/sub-acme-ea-9921/resourceGroups/rg-eu-edge/aks-edge",
        resourceName: "aks-enterprise-edge",
        category: "Compute",
        subcategory: "Virtual Machines",
        chargeType: "Usage",
        unit: "Hours",
        dailyBase: 460,
        dailyUsage: 96,
        growth: 0.12,
        tags: { environment: "production", team: "enterprise" },
      },
      {
        intToken: "intgrtn_snow_01",
        provider: "snowflake",
        billingAccount: "ACME_US_EAST_1",
        accountId: "ACME_DW_PROD",
        service: "Compute Warehouse",
        region: "AWS_US_EAST_1",
        resourceId: "snowflake:warehouse:TRANSFORM_XL",
        resourceName: "TRANSFORM_XL",
        category: "Analytics",
        subcategory: "Credits",
        chargeType: "Usage",
        unit: "Credits",
        dailyBase: 610,
        dailyUsage: 203,
        growth: 0.15,
        tags: { environment: "production", team: "data-eng", cost_center: "data-204" },
      },
      {
        intToken: "intgrtn_ddog_01",
        provider: "datadog",
        billingAccount: "dd-org-acme",
        accountId: "acme-observability",
        service: "APM & Custom Metrics",
        region: "us1",
        resourceId: "datadog:apm-hosts-prod",
        resourceName: "datadog-apm-fleet",
        category: "Observability",
        subcategory: "Hosts & Indexed Spans",
        chargeType: "Usage",
        unit: "Hosts",
        dailyBase: 390,
        dailyUsage: 145,
        growth: 0.09,
        tags: { environment: "production", team: "platform" },
      },
      {
        intToken: "intgrtn_oai_01",
        provider: "open_ai",
        billingAccount: "org-acme-openai",
        accountId: "acme-ai-prod",
        service: "GPT-4o & o3 API",
        region: "global",
        resourceId: "openai:project:copilot-prod",
        resourceName: "copilot-prod-tokens",
        category: "AI & ML",
        subcategory: "LLM Tokens",
        chargeType: "Usage",
        unit: "Tokens",
        dailyBase: 480,
        dailyUsage: 48000000,
        growth: 0.55,
        tags: { environment: "production", team: "ai-platform", feature: "copilot" },
      },
      {
        intToken: "intgrtn_ant_01",
        provider: "anthropic",
        billingAccount: "org-acme-anthropic",
        accountId: "acme-ai-prod",
        service: "Claude Sonnet / Opus",
        region: "global",
        resourceId: "anthropic:workspace:finops-agent",
        resourceName: "finops-agent-tokens",
        category: "AI & ML",
        subcategory: "LLM Tokens",
        chargeType: "Usage",
        unit: "Tokens",
        dailyBase: 340,
        dailyUsage: 29000000,
        growth: 0.48,
        tags: { environment: "production", team: "ai-platform", feature: "agent-workflows" },
      },
      {
        intToken: "intgrtn_mongo_01",
        provider: "mongo",
        billingAccount: "atlas-acme-prod",
        accountId: "atlas-cluster-01",
        service: "MongoDB Atlas M40",
        region: "us-east-1",
        resourceId: "atlas:cluster:acme-catalog-m40",
        resourceName: "acme-catalog-m40",
        category: "Database",
        subcategory: "Dedicated Cluster",
        chargeType: "Usage",
        unit: "Hours",
        dailyBase: 175,
        dailyUsage: 24,
        growth: 0.03,
        tags: { environment: "production", team: "backend" },
      },
      {
        intToken: "intgrtn_aws_prod",
        provider: "aws",
        billingAccount: "194820471001",
        accountId: "production",
        service: "AWS Enterprise Discount",
        region: "us-east-1",
        resourceId: "arn:aws:billing:edp-credit",
        resourceName: "EDP Negotiated Discount",
        category: "Credits & Discounts",
        subcategory: "Enterprise Discount",
        chargeType: "Discount",
        unit: "USD",
        dailyBase: -310,
        dailyUsage: 1,
        growth: 0.05,
        tags: { environment: "production", team: "finance" },
      },
    ];

    const insertCost = db.prepare(
      `INSERT INTO cost_records (
        workspace_token, integration_token, accrued_at, amount, currency, usage_amount, usage_unit,
        provider, billing_account_id, account_id, service, region, resource_id, resource_name,
        cost_category, cost_subcategory, charge_type, marketplace, tags_json
      ) VALUES (?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    );

    const startDt = new Date("2026-06-24T00:00:00Z");
    const totalDays = 180;
    const resourceTotals = new Map<string, number>();

    for (let dayIdx = 0; dayIdx < totalDays; dayIdx++) {
      const dt = new Date(startDt.getTime() + dayIdx * 86400000);
      const isoDate = dt.toISOString().slice(0, 10);
      const progress = dayIdx / totalDays;
      const isWeekend = dt.getUTCDay() === 0 || dt.getUTCDay() === 6;

      for (const p of profiles) {
        const wave = 1 + 0.07 * Math.sin(dayIdx / 6) + (rand() - 0.5) * 0.08;
        const wkFactor = isWeekend && p.provider !== "aws" ? 0.88 : 1.0;
        // Inject realistic anomaly spikes on recent days!
        let spike = 1.0;
        if (isoDate === "2026-12-18" && p.resourceName === "ml-inference-g5-cluster") spike = 2.45;
        if (isoDate === "2026-12-19" && p.resourceName === "copilot-prod-tokens") spike = 2.15;
        if (isoDate === "2026-12-17" && p.resourceName === "nat-prod-egress") spike = 2.8;

        const amt = Number((p.dailyBase * (1 + p.growth * progress) * wave * wkFactor * spike).toFixed(2));
        const usage = Number((p.dailyUsage * (1 + p.growth * progress) * wave * spike).toFixed(2));
        insertCost.run(
          wsMain,
          p.intToken,
          isoDate,
          amt,
          usage,
          p.unit,
          p.provider,
          p.billingAccount,
          p.accountId,
          p.service,
          p.region,
          p.resourceId,
          p.resourceName,
          p.category,
          p.subcategory,
          p.chargeType,
          JSON.stringify(p.tags)
        );
        resourceTotals.set(p.resourceId, (resourceTotals.get(p.resourceId) ?? 0) + amt);
      }
    }

    // Also seed a few rows in wsSandbox so workspace switching shows distinct data!
    for (let dayIdx = 150; dayIdx < totalDays; dayIdx++) {
      const isoDate = new Date(startDt.getTime() + dayIdx * 86400000).toISOString().slice(0, 10);
      insertCost.run(
        wsSandbox,
        "intgrtn_aws_stg",
        isoDate,
        Number((320 + rand() * 80).toFixed(2)),
        48,
        "Hours",
        "aws",
        "194820471002",
        "sandbox",
        "Amazon Elastic Compute Cloud - Compute",
        "us-west-2",
        "arn:aws:ec2:us-west-2:194820471002:instance/i-rnd9911",
        "rnd-benchmark-node",
        "Compute",
        "EC2 Instances",
        "Usage",
        JSON.stringify({ environment: "sandbox", team: "ai-platform" })
      );
    }

    // Resources inventory
    const insertResource = db.prepare(
      `INSERT INTO resources (token, workspace_token, uuid, type, label, provider, account_id, billing_account_id, region, metadata_json, tags_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const seenRes = new Set<string>();
    for (const p of profiles) {
      if (seenRes.has(p.resourceId)) continue;
      seenRes.add(p.resourceId);
      const rTok = genToken("rsrc");
      insertResource.run(
        rTok,
        wsMain,
        p.resourceId,
        p.subcategory,
        p.resourceName,
        p.provider,
        p.accountId,
        p.billingAccount,
        p.region,
        JSON.stringify({
          service: p.service,
          category: p.category,
          six_month_cost: Number((resourceTotals.get(p.resourceId) ?? 0).toFixed(2)),
          instance_type: p.resourceName.includes("g5") ? "g5.12xlarge" : p.provider === "aws" && p.category === "Compute" ? "m6i.4xlarge" : undefined,
        }),
        JSON.stringify(p.tags),
        "2026-06-24T00:00:00Z"
      );
    }

    // Saved Filters
    const sfProdAws = "svd_fltr_prod_aws";
    const sfAiAll = "svd_fltr_ai_all";
    const insertSf = db.prepare(
      `INSERT INTO saved_filters (token, workspace_token, title, filter, created_by_token, created_at) VALUES (?, ?, ?, ?, ?, ?)`
    );
    insertSf.run(sfProdAws, wsMain, "Production AWS", "costs.provider = 'aws' AND tags.name = 'environment' AND tags.value = 'production'", userAdmin, now);
    insertSf.run(sfAiAll, wsMain, "All AI & LLM Spend", "costs.provider IN ('open_ai', 'anthropic') OR costs.service LIKE '%Bedrock%'", userAdmin, now);

    // Virtual Tags (live-evaluated on all queries!)
    const insertVTag = db.prepare(
      `INSERT INTO virtual_tag_configs (token, workspace_token, key, overridable, hidden, preferred, backfill_until, collapsed_tag_keys_json, values_json, status, created_by_token, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertVTag.run(
      "vtag_business_unit",
      wsMain,
      "business_unit",
      1,
      0,
      1,
      "2026-01-01",
      JSON.stringify(["cost_center"]),
      JSON.stringify([
        {
          token: "vtv_ai_product",
          name: "AI Products",
          filter: "costs.provider IN ('open_ai', 'anthropic') OR costs.service LIKE '%Bedrock%' OR (tags.name = 'team' AND tags.value = 'ai-platform')",
        },
        {
          token: "vtv_data_platform",
          name: "Data & Analytics",
          filter: "costs.provider IN ('snowflake', 'gcp') OR (tags.name = 'team' AND tags.value = 'data-eng')",
        },
        {
          token: "vtv_shared_split",
          name: "Shared Platform (Reallocated)",
          filter: "tags.name = 'team' AND tags.value = 'platform'",
          percentages: [
            { value: "Core SaaS", pct: 60 },
            { value: "AI Products", pct: 25 },
            { value: "Data & Analytics", pct: 15 },
          ],
        },
        {
          token: "vtv_other",
          name: "Enterprise & QA",
          filter: "",
        },
      ]),
      "completed",
      userAdmin,
      "2026-07-01T00:00:00Z"
    );

    // Cost Reports
    const insertCr = db.prepare(
      `INSERT INTO cost_reports (token, workspace_token, folder_token, title, filter, groupings, settings_json, chart_type, date_bin, date_interval, saved_filter_tokens_json, business_metric_tokens_json, custom_calculation_tokens_json, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertCr.run(
      rptAll,
      wsMain,
      fldrCore,
      "All Resources",
      "",
      "provider,service",
      JSON.stringify({ include_credits: true, include_refunds: true, include_discounts: true, include_tax: true, amortize: true, unallocated: false }),
      "bar",
      "month",
      "last_3_months",
      "[]",
      JSON.stringify(["bsns_mtrc_active_users"]),
      "[]",
      1,
      "2026-01-15T09:05:00Z"
    );
    insertCr.run(
      rptAwsService,
      wsMain,
      fldrCore,
      "Cloud Spend by Service",
      "costs.provider = 'aws'",
      "provider,service",
      JSON.stringify({ include_credits: true, include_refunds: true, include_discounts: true, include_tax: true, amortize: true, unallocated: false }),
      "bar",
      "month",
      "last_3_months",
      "[]",
      "[]",
      "[]",
      0,
      "2026-02-12T10:00:00Z"
    );
    insertCr.run(
      rptAiSpend,
      wsMain,
      fldrAi,
      "LLM & AI Inference Spend",
      "costs.provider IN ('open_ai', 'anthropic') OR costs.service LIKE '%Bedrock%' OR (tags.name = 'team' AND tags.value = 'ai-platform')",
      "provider,service",
      JSON.stringify({ include_credits: true, include_refunds: true, include_discounts: true, include_tax: true, amortize: true, unallocated: false }),
      "area",
      "week",
      "last_3_months",
      "[]",
      JSON.stringify(["bsns_mtrc_ai_requests"]),
      "[]",
      0,
      "2026-04-01T10:00:00Z"
    );
    insertCr.run(
      rptProdEnv,
      wsMain,
      fldrCore,
      "Virtual Tag: Business Unit Allocation",
      "",
      "tag:business_unit",
      JSON.stringify({ include_credits: true, include_refunds: true, include_discounts: true, include_tax: true, amortize: true, unallocated: false }),
      "bar",
      "month",
      "last_6_months",
      "[]",
      "[]",
      "[]",
      0,
      "2026-07-05T10:00:00Z"
    );
    insertCr.run(
      "rprt_sandbox_01",
      wsSandbox,
      null,
      "All Resources",
      "",
      "provider,service",
      JSON.stringify({ include_credits: true, include_refunds: true, include_discounts: true, include_tax: true, amortize: true, unallocated: false }),
      "bar",
      "day",
      "last_30_days",
      "[]",
      "[]",
      "[]",
      1,
      "2026-03-01T09:00:00Z"
    );

    // Dashboards
    const insertDsh = db.prepare(
      `INSERT INTO dashboards (token, workspace_token, folder_token, title, date_bin, date_interval, saved_filter_tokens_json, widgets_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertDsh.run(
      dshExec,
      wsMain,
      fldrCore,
      "Executive FinOps Command Center",
      "month",
      "last_3_months",
      "[]",
      JSON.stringify([
        { token: "wdgt_01", widgetable_token: rptAll, title: "Total Multi-Cloud Spend", settings: { display_type: "chart" } },
        { token: "wdgt_02", widgetable_token: rptProdEnv, title: "Business Unit Chargeback (Virtual Tag)", settings: { display_type: "chart" } },
        { token: "wdgt_03", widgetable_token: rptAwsService, title: "AWS Service Breakdown", settings: { display_type: "chart" } },
        { token: "wdgt_04", widgetable_type: "free_text", title: "Q4 FinOps Notes", content: { text: "Savings Plan coverage target is 85%. Watch g5.12xlarge inference growth in us-west-2." }, settings: { display_type: "text" } },
      ]),
      "2026-02-01T00:00:00Z",
      now
    );
    insertDsh.run(
      dshAi,
      wsMain,
      fldrAi,
      "AI & Tokenomics Telemetry",
      "week",
      "last_3_months",
      "[]",
      JSON.stringify([
        { token: "wdgt_05", widgetable_token: rptAiSpend, title: "LLM & GPU Inference Trend", settings: { display_type: "chart" } },
      ]),
      "2026-04-02T00:00:00Z",
      now
    );

    // Budgets & Alerts
    const insertBudget = db.prepare(
      `INSERT INTO budgets (token, workspace_token, name, type, unit, cost_report_token, period_cadence, periods_json, child_budget_tokens_json, created_by_token, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertBudget.run(
      "bdgt_total_q4",
      wsMain,
      "Q4 Multi-Cloud Infrastructure Cap",
      "cost",
      "USD",
      rptAll,
      "monthly",
      JSON.stringify([
        { start_at: "2026-10-01", end_at: "2026-10-31", amount: "290000" },
        { start_at: "2026-11-01", end_at: "2026-11-30", amount: "305000" },
        { start_at: "2026-12-01", end_at: "2026-12-31", amount: "315000" },
      ]),
      JSON.stringify(["bdgt_ai_dec"]),
      userFinops,
      "2026-09-25T00:00:00Z"
    );
    insertBudget.run(
      "bdgt_ai_dec",
      wsMain,
      "AI & Tokenomics Monthly Budget",
      "cost",
      "USD",
      rptAiSpend,
      "monthly",
      JSON.stringify([
        { start_at: "2026-10-01", end_at: "2026-10-31", amount: "80000" },
        { start_at: "2026-11-01", end_at: "2026-11-30", amount: "90000" },
        { start_at: "2026-12-01", end_at: "2026-12-31", amount: "95000" },
      ]),
      "[]",
      userFinops,
      "2026-09-25T00:00:00Z"
    );

    db.prepare(
      `INSERT INTO budget_alerts (token, workspace_token, budget_tokens_json, threshold, duration_in_days, email_recipients_json, slack_channels_json, teams_channels_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "bdgt_alrt_01",
      wsMain,
      JSON.stringify(["bdgt_total_q4", "bdgt_ai_dec"]),
      85,
      30,
      JSON.stringify(["finops@acme-software.io"]),
      JSON.stringify(["#cloud-finops-alerts"]),
      "[]",
      now
    );

    // Anomaly Alerts
    const insertAnomaly = db.prepare(
      `INSERT INTO anomaly_alerts (token, workspace_token, cost_report_token, alerted_at, category, provider, service, amount, previous_amount, seven_day_average, status, feedback, resources_json, resource_tokens_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertAnomaly.run(
      "anmly_01",
      wsMain,
      rptAll,
      "2026-12-18T08:00:00Z",
      "Daily Spend Spike",
      "aws",
      "Amazon Elastic Compute Cloud - Compute",
      6120.4,
      2540.1,
      2485.0,
      "open",
      "",
      JSON.stringify(["ml-inference-g5-cluster"]),
      JSON.stringify([]),
      "2026-12-18T08:00:00Z"
    );
    insertAnomaly.run(
      "anmly_02",
      wsMain,
      rptAll,
      "2026-12-19T08:00:00Z",
      "Daily Spend Spike",
      "open_ai",
      "GPT-4o & o3 API",
      1595.2,
      742.8,
      720.4,
      "open",
      "",
      JSON.stringify(["copilot-prod-tokens"]),
      JSON.stringify([]),
      "2026-12-19T08:00:00Z"
    );
    insertAnomaly.run(
      "anmly_03",
      wsMain,
      rptAwsService,
      "2026-12-17T08:00:00Z",
      "Network Egress Surge",
      "aws",
      "AWS Data Transfer",
      964.15,
      341.2,
      332.9,
      "open",
      "",
      JSON.stringify(["nat-prod-egress"]),
      JSON.stringify([]),
      "2026-12-17T08:00:00Z"
    );
    insertAnomaly.run(
      "anmly_04",
      wsMain,
      rptAwsService,
      "2026-12-10T08:00:00Z",
      "Storage Growth",
      "aws",
      "Amazon Simple Storage Service",
      1410.0,
      980.0,
      990.5,
      "resolved",
      "Expected Q4 snapshot backfill",
      JSON.stringify(["acme-datalake-curated-prod"]),
      JSON.stringify([]),
      "2026-12-10T08:00:00Z"
    );

    // Cost Alerts & Events
    db.prepare(
      `INSERT INTO cost_alerts (token, workspace_token, title, interval, threshold, unit_type, minimum_threshold, report_tokens_json, email_recipients_json, slack_channels_json, teams_channels_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "cst_alrt_01",
      wsMain,
      "Daily AI Inference >20% Spike",
      "day",
      20,
      "percentage",
      250,
      JSON.stringify([rptAiSpend]),
      JSON.stringify(["ai-oncall@acme-software.io"]),
      JSON.stringify(["#ai-infra"]),
      "[]",
      "2026-08-01T00:00:00Z",
      now
    );
    db.prepare(
      `INSERT INTO cost_alert_events (token, cost_alert_token, cost_report_token, previous_cost, current_cost, change_amount, change_percentage, triggered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run("cst_evnt_01", "cst_alrt_01", rptAiSpend, 3120.5, 4890.2, 1769.7, 56.71, "2026-12-18T12:00:00Z");

    // Business Metrics (Unit Costs!)
    const bmActiveUsersValues: Array<{ date: string; amount: number; label: string }> = [];
    const bmAiReqValues: Array<{ date: string; amount: number; label: string }> = [];
    for (let m = 6; m <= 12; m++) {
      const ym = `2026-${String(m).padStart(2, "0")}-01`;
      bmActiveUsersValues.push({ date: ym, amount: 118000 + (m - 6) * 9500, label: "enterprise" });
      bmActiveUsersValues.push({ date: ym, amount: 340000 + (m - 6) * 24000, label: "self-serve" });
      bmAiReqValues.push({ date: ym, amount: 18500000 + (m - 6) * 3200000, label: "copilot" });
    }
    const insertBm = db.prepare(
      `INSERT INTO business_metrics (token, workspace_token, title, import_type, integration_token, cost_report_tokens_json, values_json, created_by_token, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertBm.run("bsns_mtrc_active_users", wsMain, "Monthly Active Customers", "csv", null, JSON.stringify([{ cost_report_token: rptAll, unit_scale: "per_unit" }]), JSON.stringify(bmActiveUsersValues), userFinops, "2026-06-25T00:00:00Z");
    insertBm.run("bsns_mtrc_ai_requests", wsMain, "AI Inference Requests", "datadog_metrics", "intgrtn_ddog_01", JSON.stringify([{ cost_report_token: rptAiSpend, unit_scale: "per_thousand" }]), JSON.stringify(bmAiReqValues), userFinops, "2026-06-25T00:00:00Z");

    // Custom Calculations
    db.prepare(
      `INSERT INTO custom_calculations (token, workspace_token, title, formula_json, filter, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run("cstm_clc_01", wsMain, "Effective Cost per 1K AI Requests", JSON.stringify({ numerator: "cost", denominator: "bsns_mtrc_ai_requests", scale: 1000 }), "costs.provider IN ('open_ai', 'anthropic')", now);

    // Canvases
    const insertCanvas = db.prepare(
      `INSERT INTO canvases (token, workspace_token, title, prompt, data_json, status, last_viewed_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertCanvas.run(
      "cnvs_aws_6mo",
      wsMain,
      "Multi-Cloud Provider Spend & Share (Last 3 Months)",
      "Show multi-cloud spend for the last 3 months grouped by provider. Add share of total spend, previous period comparison, and sort by spend descending.",
      JSON.stringify({
        columns: [
          { key: "provider", title: "Provider", type: "string" },
          { key: "accrued_cost", title: "Accrued Cost", type: "currency" },
          { key: "previous_cost", title: "Previous Period", type: "currency" },
          { key: "change_pct", title: "Change %", type: "percent" },
          { key: "share_pct", title: "Share of Total", type: "percent" },
        ],
        rows: [],
      }),
      "active",
      now,
      "2026-11-10T10:00:00Z",
      now
    );

    // Kubernetes Efficiency
    db.prepare(
      `INSERT INTO kubernetes_efficiency_reports (token, workspace_token, title, filter, groupings, date_interval, date_bucket, aggregated_by, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run("k8s_eff_default", wsMain, "EKS Production Efficiency", "", "namespace", "last_30_days", "day", "amount", 1, now);

    const k8sNamespaces = [
      { cluster: "eks-us-east-1-prod", ns: "api-gateway", ctrl: "Deployment/api-edge", cat: "Compute", amt: 840, idle: 145, cpu: 78, mem: 82 },
      { cluster: "eks-us-east-1-prod", ns: "ai-inference", ctrl: "StatefulSet/vllm-workers", cat: "GPU", amt: 1320, idle: 410, cpu: 64, mem: 71 },
      { cluster: "eks-us-east-1-prod", ns: "payments-core", ctrl: "Deployment/ledger-svc", cat: "Compute", amt: 520, idle: 62, cpu: 86, mem: 88 },
      { cluster: "eks-us-east-1-prod", ns: "data-pipelines", ctrl: "CronJob/spark-etl", cat: "Compute", amt: 610, idle: 245, cpu: 52, mem: 59 },
      { cluster: "eks-us-east-1-prod", ns: "monitoring", ctrl: "DaemonSet/otel-collector", cat: "Observability", amt: 290, idle: 58, cpu: 79, mem: 81 },
    ];
    const insertK8s = db.prepare(
      `INSERT INTO kubernetes_metrics (workspace_token, accrued_at, cluster_id, namespace, controller, pod, category, labels_json, amount, idle_cost, cpu_efficiency, memory_efficiency)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (let d = 150; d < totalDays; d++) {
      const isoDate = new Date(startDt.getTime() + d * 86400000).toISOString().slice(0, 10);
      for (const k of k8sNamespaces) {
        const j = 0.92 + rand() * 0.16;
        insertK8s.run(
          wsMain,
          isoDate,
          k.cluster,
          k.ns,
          k.ctrl,
          `${k.ns}-pod-01`,
          k.cat,
          JSON.stringify({ app: k.ns, cluster: k.cluster }),
          Number((k.amt * j).toFixed(2)),
          Number((k.idle * j).toFixed(2)),
          Number((k.cpu + (rand() - 0.5) * 4).toFixed(1)),
          Number((k.mem + (rand() - 0.5) * 4).toFixed(1))
        );
      }
    }

    // Financial Commitments & Report
    db.prepare(
      `INSERT INTO financial_commitment_reports (token, workspace_token, title, filter, groupings, date_interval, date_bucket, on_demand_costs_scope, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run("fnc_cmmtmnt_default", wsMain, "AWS Savings Plans & RI Coverage", "", "commitment_type,service", "last_6_months", "month", "discountable", 1, now);

    const insertCommit = db.prepare(
      `INSERT INTO financial_commitments (token, workspace_token, commitment_type, provider, account_id, service, instance_family, region, term_months, payment_option, hourly_commitment, utilization_pct, coverage_pct, monthly_savings, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertCommit.run("cmtmnt_sp_01", wsMain, "Compute Savings Plan", "aws", "194820471001", "Amazon EC2", "m6i / c7i / g5", "us-east-1", 36, "No Upfront", 84.5, 98.4, 74.2, 24800, "2028-04-01");
    insertCommit.run("cmtmnt_ri_rds", wsMain, "RDS Reserved Instance", "aws", "194820471001", "Amazon RDS", "db.r6i.4xlarge", "us-east-1", 12, "Partial Upfront", 18.2, 100.0, 82.0, 4920, "2027-06-15");
    insertCommit.run("cmtmnt_cud_gcp", wsMain, "GCP Committed Use Discount", "gcp", "acme-analytics-prod", "BigQuery Slots", "200 Slots", "us-central1", 12, "Monthly", 12.0, 94.5, 68.0, 3150, "2027-09-01");

    // Network Flow Reports & Logs
    db.prepare(
      `INSERT INTO network_flow_reports (token, workspace_token, title, filter, groupings, date_interval, flow_direction, flow_weight, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run("ntwrk_flw_default", wsMain, "AWS Cross-AZ & Internet Egress", "", "traffic_category,region", "last_30_days", "egress", "costs", 1, now);

    const insertFlow = db.prepare(
      `INSERT INTO network_flow_logs (workspace_token, accrued_at, provider, account_id, region, traffic_category, peer_region, source_resource, destination_resource, bytes_transferred, cost_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const flowPatterns = [
      { cat: "Cross-AZ Data Transfer", reg: "us-east-1", peer: "us-east-1b", src: "api-gateway-asg-prod", dst: "ledger-pg-primary", gb: 1850, cost: 185.0 },
      { cat: "Internet Egress", reg: "us-east-1", peer: "internet", src: "nat-prod-egress", dst: "external-clients", gb: 2240, cost: 201.6 },
      { cat: "Cross-Region Replication", reg: "us-east-1", peer: "us-west-2", src: "acme-datalake-curated-prod", dst: "ml-inference-g5-cluster", gb: 1420, cost: 28.4 },
    ];
    for (let d = 150; d < totalDays; d++) {
      const isoDate = new Date(startDt.getTime() + d * 86400000).toISOString().slice(0, 10);
      for (const f of flowPatterns) {
        const j = 0.85 + rand() * 0.3;
        insertFlow.run(wsMain, isoDate, "aws", "194820471001", f.reg, f.cat, f.peer, f.src, f.dst, Math.round(f.gb * j * 1e9), Number((f.cost * j).toFixed(2)));
      }
    }

    // Resource Reports
    db.prepare(
      `INSERT INTO resource_reports (token, workspace_token, folder_token, title, filter, columns_json, created_by_token, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run("rsrc_rprt_01", wsMain, fldrCore, "All Active Cloud Resources", "", JSON.stringify(["label", "provider", "type", "account_id", "region", "six_month_cost"]), userAdmin, now);

    // Recommendations (Autopilot!)
    const insertRec = db.prepare(
      `INSERT INTO recommendations (token, workspace_token, type, category, provider, provider_account_id, service, description, potential_savings, resources_affected_count, status, resources_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertRec.run(
      "rcmndtn_01",
      wsMain,
      "ec2_rightsizing",
      "Compute Rightsizing",
      "aws",
      "194820471001",
      "Amazon EC2",
      "Downsize underutilized g5.12xlarge nodes in us-west-2 (avg GPU util 29%) to g5.4xlarge during off-peak hours",
      14200,
      4,
      "open",
      JSON.stringify([{ resource_id: "i-0b82c4190a4412cc", current: "g5.12xlarge", recommended: "g5.4xlarge", monthly_savings: 14200 }]),
      now
    );
    insertRec.run(
      "rcmndtn_02",
      wsMain,
      "aws_ebs_gp2_to_gp3",
      "Storage Optimization",
      "aws",
      "194820471001",
      "Amazon EBS",
      "Migrate 38 unoptimized gp2 EBS volumes (22.4 TB total) to gp3 for identical IOPS at 20% lower cost",
      1840,
      38,
      "open",
      JSON.stringify([{ resource_id: "vol-08271bc920", current: "gp2 22.4TB", recommended: "gp3 22.4TB", monthly_savings: 1840 }]),
      now
    );
    insertRec.run(
      "rcmndtn_03",
      wsMain,
      "kubernetes_idle_requests",
      "Kubernetes Rightsizing",
      "kubernetes",
      "eks-us-east-1-prod",
      "EKS ai-inference",
      "Lower CPU/Memory requests on StatefulSet/vllm-workers to match P95 usage and reclaim 31% idle capacity",
      6150,
      6,
      "open",
      JSON.stringify([{ resource_id: "StatefulSet/vllm-workers", current: "64 vCPU req", recommended: "44 vCPU req", monthly_savings: 6150 }]),
      now
    );
    insertRec.run(
      "rcmndtn_04",
      wsMain,
      "savings_plan_purchase",
      "Financial Commitments",
      "aws",
      "194820471001",
      "Compute Savings Plan",
      "Increase Compute Savings Plan coverage from 74.2% to 88% (+$22/hr 1-Yr No Upfront) based on steady baseline",
      5480,
      1,
      "open",
      JSON.stringify([{ resource_id: "194820471001", current: "74.2% coverage", recommended: "88.0% coverage", monthly_savings: 5480 }]),
      now
    );

    // Scenario Models
    db.prepare(
      `INSERT INTO scenario_models (token, workspace_token, title, priority, provider, service, periods_json, created_by_token, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "scnr_mdl_01",
      wsMain,
      "2027 Graviton4 + 88% SP Commitment Plan",
      1,
      "aws",
      "Amazon Elastic Compute Cloud - Compute",
      JSON.stringify([
        { period: "2027-Q1", baseline_monthly: 148000, discount_pct: 18, growth_pct: 4, projected_monthly: 126214 },
        { period: "2027-Q2", baseline_monthly: 154000, discount_pct: 22, growth_pct: 5, projected_monthly: 126126 },
        { period: "2027-Q3", baseline_monthly: 161000, discount_pct: 24, growth_pct: 5, projected_monthly: 128478 },
      ]),
      userFinops,
      now,
      now
    );

    // Segments
    db.prepare(
      `INSERT INTO segments (token, workspace_token, title, description, filter, parent_segment_token, track_unallocated, priority, report_token, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run("sgmnt_prod_core", wsMain, "Core Production", "Production AWS & Datadog infrastructure", "tags.name = 'environment' AND tags.value = 'production'", null, 1, 1, rptProdEnv, now);

    // Annotations
    db.prepare(
      `INSERT INTO annotations (token, workspace_token, report_tokens_json, date, title, description, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run("anttn_01", wsMain, JSON.stringify([rptAll, rptAiSpend]), "2026-11-15", "o3 Copilot Rollout", "Launched AI Copilot v2 to all enterprise workspaces", now);

    // LLM Tokenomics Logs
    const insertLlm = db.prepare(
      `INSERT INTO llm_token_logs (workspace_token, accrued_at, provider, model, feature, team_tag, user_tier, requests, input_tokens, output_tokens, cached_tokens, cost_amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const llmModels = [
      { prov: "open_ai", model: "gpt-4o", feature: "copilot-autocomplete", team: "ai-platform", reqs: 145000, inTok: 32000000, outTok: 8500000, cached: 12000000, cost: 340 },
      { prov: "open_ai", model: "o3-mini", feature: "deep-code-review", team: "ai-platform", reqs: 38000, inTok: 14000000, outTok: 6200000, cached: 3100000, cost: 245 },
      { prov: "anthropic", model: "claude-sonnet-4", feature: "finops-agent", team: "ai-platform", reqs: 52000, inTok: 19000000, outTok: 5400000, cached: 8900000, cost: 265 },
      { prov: "aws", model: "bedrock/claude-3-7-sonnet", feature: "doc-summarizer", team: "data-eng", reqs: 41000, inTok: 11000000, outTok: 3200000, cached: 2400000, cost: 190 },
    ];
    for (let d = 150; d < totalDays; d++) {
      const isoDate = new Date(startDt.getTime() + d * 86400000).toISOString().slice(0, 10);
      for (const m of llmModels) {
        const j = 0.8 + rand() * 0.45;
        insertLlm.run(
          wsMain,
          isoDate,
          m.prov,
          m.model,
          m.feature,
          m.team,
          "enterprise",
          Math.round(m.reqs * j),
          Math.round(m.inTok * j),
          Math.round(m.outTok * j),
          Math.round(m.cached * j),
          Number((m.cost * j).toFixed(2))
        );
      }
    }

    // MSP Billing Profiles, Rules, Managed Accounts, Invoices
    db.prepare(
      `INSERT INTO billing_profiles (token, nickname, billing_info_json, business_info_json, banking_info_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run("bllng_prfl_01", "Acme MSP Standard Profile", JSON.stringify({ company_name: "Acme Cloud Services LLC", email: "billing@acme-software.io" }), JSON.stringify({ tax_id: "US-94-3910281" }), JSON.stringify({ bank_name: "Mercury Commercial" }), now);

    db.prepare(
      `INSERT INTO billing_rules (token, title, type, provider, service, percentage, start_date, apply_to_all, created_by_token, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run("bllng_rl_01", "AWS Managed Services Fee (+8%)", "Adjustment", "aws", "", "8.0", "2026-01-01", 1, userFinops, now);

    db.prepare(
      `INSERT INTO managed_accounts (token, name, contact_email, email_domain, payment_terms_days, billing_rule_tokens_json, msp_billing_profile_token, include_managed_account_integrations, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run("mngd_accnt_01", "Northwind Retail Subsidiary", "cloud-ap@northwind.example", "northwind.example", 30, JSON.stringify(["bllng_rl_01"]), "bllng_prfl_01", 1, now);

    db.prepare(
      `INSERT INTO invoices (token, invoice_number, account_token, account_name, billing_period_start, billing_period_end, total, status, adjustments_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run("inv_2026_11", "INV-2026-0011", "mngd_accnt_01", "Northwind Retail Subsidiary", "2026-11-01", "2026-11-30", 48420.5, "approved", JSON.stringify([{ description: "Managed Services Uplift (8%)", amount: 3586.7 }]), "2026-12-01T00:00:00Z", now);

    // Exchange rates
    const insertFx = db.prepare(
      `INSERT INTO exchange_rates (base_currency_code, currency_code, rate, effective_date) VALUES (?, ?, ?, ?)`
    );
    insertFx.run("USD", "USD", 1.0, "2026-12-20");
    insertFx.run("USD", "EUR", 0.92, "2026-12-20");
    insertFx.run("USD", "GBP", 0.79, "2026-12-20");
    insertFx.run("USD", "CAD", 1.38, "2026-12-20");
    insertFx.run("USD", "JPY", 151.4, "2026-12-20");

    // Ingest Token & Access Policy
    db.prepare(
      `INSERT INTO ingest_tokens (token_id, workspace_token, description, token_preview, created_at) VALUES (?, ?, ?, ?, ?)`
    ).run("ing_tok_01", wsMain, "LiteLLM & Custom Telemetry Ingest", "vntg_ing_••••••••9f2a", now);

    db.prepare(
      `INSERT INTO access_policies (token, workspace_token, title, document_json, created_at) VALUES (?, ?, ?, ?, ?)`
    ).run("acs_plcy_01", wsMain, "Engineering Cost Viewer Policy", JSON.stringify({ version: "2026-01", statements: [{ effect: "Allow", actions: ["cost_reports:read", "dashboards:read", "instances:read"], resources: ["*"] }] }), now);

    // Audit Logs
    const insertAudit = db.prepare(
      `INSERT INTO audit_logs (token, workspace_token, user_email, action, object_type, object_token, summary, metadata_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertAudit.run("adt_lg_01", wsMain, "devon@acme-software.io", "create", "VirtualTagConfig", "vtag_business_unit", "Created virtual tag 'business_unit' with shared platform reallocation", "{}", "2026-12-15T14:20:00Z");
    insertAudit.run("adt_lg_02", wsMain, "maya@acme-software.io", "approve", "Invoice", "inv_2026_11", "Approved MSP invoice INV-2026-0011 ($48,420.50)", "{}", "2026-12-16T11:05:00Z");
    insertAudit.run("adt_lg_03", wsMain, "liam@acme-software.io", "update", "CostReport", rptAiSpend, "Updated VQL filter for LLM & AI Inference Spend", "{}", "2026-12-18T09:42:00Z");

    // Agent Thread
    db.prepare(
      `INSERT INTO agent_threads (token, workspace_token, title, messages_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      "agnt_thrd_01",
      wsMain,
      "Investigate December GPU & OpenAI Spend Spike",
      JSON.stringify([
        {
          role: "user",
          content: "Why did our AWS and OpenAI spend spike on Dec 18-19?",
          timestamp: "2026-12-19T14:10:00Z",
        },
        {
          role: "assistant",
          content:
            "I queried your **Acme Software** cost warehouse for Dec 12–19:\n\n1. **AWS EC2 (`ml-inference-g5-cluster`, `us-west-2`)** jumped **+141%** on Dec 18 (`$6,120.40` vs `$2,485.00` 7-day avg) due to `g5.12xlarge` scaling.\n2. **OpenAI (`GPT-4o & o3 API`)** jumped **+121%** on Dec 19 (`$1,595.20` vs `$720.40` 7-day avg) driven by `copilot-autocomplete`.\n\n**Recommended action:** Downsizing idle `g5.12xlarge` nodes to `g5.4xlarge` saves **~$14,200/mo** (see Recommendation `rcmndtn_01`).",
          timestamp: "2026-12-19T14:10:04Z",
        },
      ]),
      "2026-12-19T14:10:00Z",
      "2026-12-19T14:10:04Z"
    );

    db.exec("COMMIT");
    seededFlag.__northstarSeeded = true;
    return { workspaceToken: wsMain };
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
