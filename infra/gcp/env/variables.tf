variable "project_id" {
  type = string
}

variable "region" {
  type    = string
  default = "europe-west1"
}

variable "env" {
  type = string
  validation {
    condition     = contains(["stage", "prod"], var.env)
    error_message = "env must be stage or prod."
  }
}

variable "image" {
  type        = string
  description = "Container image by digest, e.g. europe-west1-docker.pkg.dev/p/gaming-web/web@sha256:..."
}

variable "max_instances" {
  type    = number
  default = 3
}
