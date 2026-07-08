/**
 * Per-connector connection forms for the create-room flow.
 *
 * Fields mirror the real parameters each source's Python driver/SDK expects, so
 * the payload maps cleanly onto the adapters in `api/app/domain/connectors/`:
 *   postgres    → psycopg / libpq          (sslmode, dbname)
 *   mysql       → PyMySQL / mysqlclient     (ssl_mode)
 *   sqlserver   → pyodbc (ODBC Driver 18)   (DRIVER, Encrypt, TrustServerCertificate)
 *   mongodb     → pymongo                    (URI or host + authSource + tls)
 *   clickhouse  → clickhouse-connect         (secure → 8443/8123)
 *   bigquery    → google-cloud-bigquery      (service-account JSON, project, dataset)
 *   snowflake   → snowflake-connector-python (account, authenticator, warehouse, role)
 *   redshift    → redshift_connector         (DB creds or IAM)
 *   databricks  → databricks-sql-connector   (server_hostname, http_path, PAT)
 *   sheets      → gspread / Sheets API        (spreadsheet URL + service-account JSON)
 */
import type { ConnectorKind } from "@/lib/mock";

export type FieldType =
  | "text"
  | "password"
  | "number"
  | "select"
  | "toggle"
  | "file"
  | "textarea";

export interface ConnectorField {
  name: string;
  label: string;
  type?: FieldType; // defaults to "text"
  placeholder?: string;
  help?: string;
  default?: string | boolean;
  options?: { value: string; label: string }[]; // for "select"
  optional?: boolean;
  advanced?: boolean; // collapsed under "Advanced settings"
  full?: boolean; // span both columns (URIs, JSON, tokens)
  /** Only render when another field currently equals a value (auth-method switches). */
  showIf?: { field: string; equals: string };
}

export interface ConnectorForm {
  blurb: string;
  docsUrl: string;
  /** File-upload connectors (CSV/Excel) show a dropzone instead of fields. */
  upload?: boolean;
  fields: ConnectorField[];
}

// Shared building blocks -------------------------------------------------
const host = (placeholder: string): ConnectorField => ({
  name: "host",
  label: "Host",
  placeholder,
});
const port = (def: string): ConnectorField => ({
  name: "port",
  label: "Port",
  type: "number",
  default: def,
});
const database: ConnectorField = {
  name: "database",
  label: "Database",
  placeholder: "production",
};
const user: ConnectorField = {
  name: "user",
  label: "User",
  placeholder: "datacove_readonly",
  help: "A read-only role is strongly recommended.",
};
const password: ConnectorField = {
  name: "password",
  label: "Password",
  type: "password",
};

const sslmodeOptions = [
  { value: "disable", label: "disable" },
  { value: "allow", label: "allow" },
  { value: "prefer", label: "prefer" },
  { value: "require", label: "require" },
  { value: "verify-ca", label: "verify-ca" },
  { value: "verify-full", label: "verify-full" },
];

export const connectorForms: Record<ConnectorKind, ConnectorForm> = {
  postgres: {
    blurb: "Connect a PostgreSQL database via a read-only role.",
    docsUrl: "https://www.postgresql.org/docs/current/libpq-connect.html",
    fields: [
      host("db.acme.internal"),
      port("5432"),
      database,
      user,
      password,
      {
        name: "sslmode",
        label: "SSL mode",
        type: "select",
        default: "require",
        options: sslmodeOptions,
        help: "How TLS is negotiated (libpq sslmode).",
      },
      {
        name: "schema",
        label: "Schema",
        placeholder: "public",
        default: "public",
        optional: true,
        advanced: true,
      },
    ],
  },

  mysql: {
    blurb: "Connect a MySQL or MariaDB database with read access.",
    docsUrl:
      "https://dev.mysql.com/doc/connector-python/en/connector-python-connectargs.html",
    fields: [
      host("db.acme.internal"),
      port("3306"),
      database,
      user,
      password,
      {
        name: "ssl_mode",
        label: "SSL mode",
        type: "select",
        default: "PREFERRED",
        advanced: true,
        options: [
          { value: "DISABLED", label: "DISABLED" },
          { value: "PREFERRED", label: "PREFERRED" },
          { value: "REQUIRED", label: "REQUIRED" },
          { value: "VERIFY_CA", label: "VERIFY_CA" },
          { value: "VERIFY_IDENTITY", label: "VERIFY_IDENTITY" },
        ],
      },
    ],
  },

  sqlserver: {
    blurb: "Connect Microsoft SQL Server through the ODBC Driver 18.",
    docsUrl:
      "https://learn.microsoft.com/en-us/sql/connect/python/pyodbc/step-3-proof-of-concept-connecting-to-sql-using-pyodbc",
    fields: [
      { ...host("sql.acme.internal"), label: "Server" },
      port("1433"),
      { ...database, placeholder: "Production" },
      { ...user, label: "User (UID)" },
      { ...password, label: "Password (PWD)" },
      {
        name: "encrypt",
        label: "Encrypt",
        type: "select",
        default: "yes",
        options: [
          { value: "yes", label: "yes" },
          { value: "strict", label: "strict" },
          { value: "no", label: "no" },
        ],
      },
      {
        name: "trustServerCertificate",
        label: "Trust server certificate",
        type: "toggle",
        default: false,
        help: "Only enable for self-signed certs in dev.",
      },
      {
        name: "driver",
        label: "ODBC driver",
        type: "select",
        default: "ODBC Driver 18 for SQL Server",
        advanced: true,
        options: [
          { value: "ODBC Driver 18 for SQL Server", label: "ODBC Driver 18" },
          { value: "ODBC Driver 17 for SQL Server", label: "ODBC Driver 17" },
        ],
      },
    ],
  },

  mongodb: {
    blurb: "Connect MongoDB. Collections are sampled to infer a schema.",
    docsUrl:
      "https://pymongo.readthedocs.io/en/stable/api/pymongo/mongo_client.html",
    fields: [
      {
        name: "authMethod",
        label: "Connect using",
        type: "select",
        default: "uri",
        options: [
          { value: "uri", label: "Connection string" },
          { value: "fields", label: "Host & credentials" },
        ],
      },
      {
        name: "uri",
        label: "Connection string",
        placeholder: "mongodb+srv://user:pass@cluster.acme.mongodb.net",
        full: true,
        showIf: { field: "authMethod", equals: "uri" },
        help: "Standard mongodb:// or SRV mongodb+srv:// URI.",
      },
      { ...host("cluster.acme.mongodb.net"), showIf: { field: "authMethod", equals: "fields" } },
      { ...port("27017"), showIf: { field: "authMethod", equals: "fields" } },
      {
        name: "username",
        label: "Username",
        showIf: { field: "authMethod", equals: "fields" },
      },
      {
        ...password,
        showIf: { field: "authMethod", equals: "fields" },
      },
      {
        name: "authSource",
        label: "Auth source",
        default: "admin",
        advanced: true,
        showIf: { field: "authMethod", equals: "fields" },
      },
      {
        name: "tls",
        label: "Use TLS",
        type: "toggle",
        default: true,
        advanced: true,
        showIf: { field: "authMethod", equals: "fields" },
      },
      { ...database, placeholder: "app", help: "Database to open in this room." },
    ],
  },

  clickhouse: {
    blurb: "Connect a ClickHouse cluster over the HTTP interface.",
    docsUrl: "https://clickhouse.com/docs/integrations/python",
    fields: [
      host("acme.clickhouse.cloud"),
      port("8443"),
      { ...database, placeholder: "default", default: "default" },
      { ...user, name: "username", label: "Username", default: "default" },
      password,
      {
        name: "secure",
        label: "Secure (HTTPS)",
        type: "toggle",
        default: true,
        help: "Use TLS on port 8443. Required for ClickHouse Cloud.",
      },
    ],
  },

  bigquery: {
    blurb: "Connect a BigQuery dataset with a service account.",
    docsUrl:
      "https://cloud.google.com/bigquery/docs/authentication/service-account-file",
    fields: [
      { name: "project", label: "Project ID", placeholder: "acme-analytics" },
      { name: "dataset", label: "Dataset", placeholder: "events" },
      {
        name: "credentials",
        label: "Service account key (JSON)",
        type: "file",
        full: true,
        help: "Needs BigQuery Data Viewer + Job User on the project.",
      },
      {
        name: "location",
        label: "Location",
        placeholder: "US",
        optional: true,
        advanced: true,
      },
    ],
  },

  snowflake: {
    blurb: "Connect a Snowflake warehouse with read access to your schema.",
    docsUrl:
      "https://docs.snowflake.com/en/developer-guide/python-connector/python-connector-connect",
    fields: [
      {
        name: "account",
        label: "Account identifier",
        placeholder: "orgname-account_name",
        help: "From your account URL — omit the .snowflakecomputing.com suffix.",
      },
      { ...user, help: undefined },
      {
        name: "authMethod",
        label: "Authentication",
        type: "select",
        default: "password",
        options: [
          { value: "password", label: "Password" },
          { value: "keypair", label: "Key-pair (JWT)" },
          { value: "externalbrowser", label: "SSO (external browser)" },
        ],
      },
      {
        ...password,
        showIf: { field: "authMethod", equals: "password" },
      },
      {
        name: "privateKey",
        label: "Private key (PEM)",
        type: "file",
        full: true,
        showIf: { field: "authMethod", equals: "keypair" },
        help: "Sets authenticator=SNOWFLAKE_JWT.",
      },
      {
        name: "privateKeyPassphrase",
        label: "Private key passphrase",
        type: "password",
        optional: true,
        showIf: { field: "authMethod", equals: "keypair" },
      },
      { name: "warehouse", label: "Warehouse", placeholder: "ANALYTICS_WH" },
      { ...database, placeholder: "LEDGER" },
      { name: "schema", label: "Schema", placeholder: "PUBLIC", default: "PUBLIC" },
      {
        name: "role",
        label: "Role",
        placeholder: "DATACOVE_RO",
        optional: true,
        advanced: true,
      },
    ],
  },

  redshift: {
    blurb: "Connect an Amazon Redshift cluster.",
    docsUrl:
      "https://docs.aws.amazon.com/redshift/latest/mgmt/python-configuration-options.html",
    fields: [
      {
        ...host("examplecluster.abc123.us-east-1.redshift.amazonaws.com"),
        label: "Endpoint",
        full: true,
      },
      port("5439"),
      { ...database, placeholder: "dev", default: "dev" },
      {
        name: "authMethod",
        label: "Authentication",
        type: "select",
        default: "database",
        options: [
          { value: "database", label: "Database credentials" },
          { value: "iam", label: "IAM" },
        ],
      },
      { ...user, showIf: { field: "authMethod", equals: "database" } },
      { ...password, showIf: { field: "authMethod", equals: "database" } },
      {
        name: "region",
        label: "AWS region",
        placeholder: "us-east-1",
        showIf: { field: "authMethod", equals: "iam" },
      },
      {
        name: "clusterIdentifier",
        label: "Cluster identifier",
        placeholder: "examplecluster",
        showIf: { field: "authMethod", equals: "iam" },
      },
      {
        name: "dbUser",
        label: "DB user",
        placeholder: "awsuser",
        showIf: { field: "authMethod", equals: "iam" },
      },
    ],
  },

  databricks: {
    blurb: "Connect a Databricks SQL warehouse with a personal access token.",
    docsUrl: "https://docs.databricks.com/aws/en/dev-tools/python-sql-connector",
    fields: [
      {
        name: "server_hostname",
        label: "Server hostname",
        placeholder: "acme.cloud.databricks.com",
        full: true,
        help: "From the SQL warehouse's Connection Details tab.",
      },
      {
        name: "http_path",
        label: "HTTP path",
        placeholder: "/sql/1.0/warehouses/abc123",
        full: true,
      },
      {
        name: "access_token",
        label: "Access token (PAT)",
        type: "password",
        full: true,
      },
      { name: "catalog", label: "Catalog", placeholder: "main", default: "main" },
      {
        name: "schema",
        label: "Schema",
        placeholder: "default",
        default: "default",
      },
    ],
  },

  sheets: {
    blurb: "Connect a Google Sheet. Each tab becomes a table in the room.",
    docsUrl: "https://docs.gspread.org/en/latest/oauth2.html",
    fields: [
      {
        name: "url",
        label: "Spreadsheet URL or ID",
        placeholder: "https://docs.google.com/spreadsheets/d/…",
        full: true,
      },
      {
        name: "credentials",
        label: "Service account key (JSON)",
        type: "file",
        full: true,
        help: "Share the sheet (Viewer) with this service account's email.",
      },
    ],
  },

  csv: {
    blurb:
      "Upload CSV or Excel files. Each CSV becomes a table; each Excel sheet becomes its own table.",
    docsUrl: "",
    upload: true,
    fields: [],
  },
};

/** Display order in the picker — databases, then warehouses, then files. */
export const connectorOrder: ConnectorKind[] = [
  "postgres",
  "mysql",
  "sqlserver",
  "mongodb",
  "clickhouse",
  "bigquery",
  "snowflake",
  "redshift",
  "databricks",
  "sheets",
  "csv",
];

/** Fields currently visible given the entered values (resolves showIf). */
export function visibleFields(
  form: ConnectorForm,
  values: Record<string, string | boolean>
): ConnectorField[] {
  return form.fields.filter(
    (f) => !f.showIf || values[f.showIf.field] === f.showIf.equals
  );
}

/** Default value map for a form — seeds selects/toggles so showIf resolves. */
export function defaultValues(
  form: ConnectorForm
): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (const f of form.fields) {
    if (f.default !== undefined) out[f.name] = f.default;
    else if (f.type === "toggle") out[f.name] = false;
  }
  return out;
}
