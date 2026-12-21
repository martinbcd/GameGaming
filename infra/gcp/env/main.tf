terraform {
  required_version = ">= 1.10"

  # bucket and prefix come from: tofu init -backend-config=bucket=... -backend-config=prefix=env/<env>
  backend "gcs" {}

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
