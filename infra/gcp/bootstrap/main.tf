# One-time admin setup (local state). Run with your own gcloud credentials:
#   gcloud auth application-default login
#   tofu init && tofu apply -var project_id=... -var state_bucket=... -var github_repo=owner/name
terraform {
  required_version = ">= 1.10"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
}

variable "project_id" {
  type = string
}

variable "region" {
  type    = string
  default = "europe-west1"
}

variable "state_bucket" {
  type        = string
  description = "Globally unique name for the OpenTofu state bucket"
}

variable "github_repo" {
  type        = string
  description = "GitHub repository allowed to deploy, as owner/name"
}

variable "environments" {
  type    = list(string)
  default = ["stage", "prod"]
}

locals {
  # iam + sts back the service accounts and GitHub OIDC token exchange below
  apis = [
    "run.googleapis.com",
    "artifactregistry.googleapis.com",
    "iamcredentials.googleapis.com",
    "iam.googleapis.com",
    "sts.googleapis.com",
  ]
  deploy_project_roles = ["roles/run.admin", "roles/artifactregistry.writer"]
  deploy_bindings = {
    for pair in setproduct(var.environments, local.deploy_project_roles) :
    "${pair[0]}/${pair[1]}" => { env = pair[0], role = pair[1] }
  }
}

resource "google_project_service" "apis" {
  for_each           = toset(local.apis)
  service            = each.value
  disable_on_destroy = false
}

resource "google_storage_bucket" "state" {
  name                        = var.state_bucket
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }

  lifecycle {
    prevent_destroy = true
  }
}

resource "google_artifact_registry_repository" "web" {
  location      = var.region
  repository_id = "gaming-web"
  format        = "DOCKER"

  cleanup_policies {
    id     = "keep-last-10"
    action = "KEEP"
    most_recent_versions {
      keep_count = 10
    }
  }

  cleanup_policies {
    id     = "delete-rest"
    action = "DELETE"
    condition {
      tag_state = "ANY"
    }
  }

  depends_on = [google_project_service.apis]
}

resource "google_iam_workload_identity_pool" "github" {
  workload_identity_pool_id = "github"
  display_name              = "GitHub Actions"
  depends_on                = [google_project_service.apis]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = "github-oidc"
  display_name                       = "GitHub OIDC"
  attribute_condition                = "assertion.repository == '${var.github_repo}'"
  attribute_mapping = {
    "google.subject"        = "assertion.sub"
    "attribute.repository"  = "assertion.repository"
    "attribute.environment" = "assertion.environment"
  }

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

# Cloud Run identity per environment, with no project roles at all.
resource "google_service_account" "runtime" {
  for_each     = toset(var.environments)
  account_id   = "gaming-run-${each.key}"
  display_name = "gaming-web ${each.key} runtime"
  depends_on   = [google_project_service.apis]
}

resource "google_service_account" "deploy" {
  for_each     = toset(var.environments)
  account_id   = "gaming-deploy-${each.key}"
  display_name = "gaming-web ${each.key} deploy (GitHub Actions)"
  depends_on   = [google_project_service.apis]
}

# Only workflow runs in the matching GitHub environment can impersonate each deploy SA.
# Matched on the environment claim, not sub: new repos get sub "repo:owner@id/name@id:...".
resource "google_service_account_iam_member" "deploy_wif" {
  for_each           = toset(var.environments)
  service_account_id = google_service_account.deploy[each.key].name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.environment/${each.key}"
}

resource "google_project_iam_member" "deploy" {
  for_each = local.deploy_bindings
  project  = var.project_id
  role     = each.value.role
  member   = "serviceAccount:${google_service_account.deploy[each.value.env].email}"
}

# serviceAccountUser on its own runtime SA only, not project-wide (stage cannot act as prod).
resource "google_service_account_iam_member" "deploy_acts_as_runtime" {
  for_each           = toset(var.environments)
  service_account_id = google_service_account.runtime[each.key].name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.deploy[each.key].email}"
}

resource "google_storage_bucket_iam_member" "deploy_state" {
  for_each = toset(var.environments)
  bucket   = google_storage_bucket.state.name
  role     = "roles/storage.objectAdmin"
  member   = "serviceAccount:${google_service_account.deploy[each.key].email}"
}

output "state_bucket" {
  value = google_storage_bucket.state.name
}

output "artifact_registry_url" {
  value = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.web.repository_id}"
}

output "wif_provider_name" {
  value = google_iam_workload_identity_pool_provider.github.name
}

output "deploy_service_accounts" {
  value = { for env, sa in google_service_account.deploy : env => sa.email }
}

output "runtime_service_accounts" {
  value = { for env, sa in google_service_account.runtime : env => sa.email }
}
