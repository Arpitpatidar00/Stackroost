// Data-driven storage catalog registry: maps path globs to a StorageCategory
// and SafetyClass so Overview, Space Explorer badges, and cleanup groups share
// one source of truth.

use crate::services::maclean::store::Rules;
use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[repr(u8)]
#[serde(rename_all = "snake_case")]
pub enum SafetyClass {
    SafeCache = 0,
    Rebuildable = 1,
    ContainerVm = 2,
    Sdk = 3,
    AiModel = 4,
    Personal = 5,
    Protected = 6,
}

impl SafetyClass {
    pub fn is_cleanable(self) -> bool {
        matches!(self, Self::SafeCache | Self::Rebuildable)
    }

    pub fn from_u8(v: u8) -> Self {
        match v {
            0 => Self::SafeCache,
            1 => Self::Rebuildable,
            2 => Self::ContainerVm,
            3 => Self::Sdk,
            4 => Self::AiModel,
            5 => Self::Personal,
            _ => Self::Protected,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[repr(u8)]
#[serde(rename_all = "snake_case")]
pub enum StorageCategory {
    Applications = 0,
    Projects = 1,
    LibraryCaches = 2,
    LibraryAppData = 3,
    ContainersVms = 4,
    DevToolchains = 5,
    MobileSdks = 6,
    AiModels = 7,
    Homebrew = 8,
    Downloads = 9,
    DocumentsMedia = 10,
    Trash = 11,
    SystemData = 12,
    Other = 13,
}

impl StorageCategory {
    pub const ALL: [Self; 14] = [
        Self::Applications,
        Self::Projects,
        Self::LibraryCaches,
        Self::LibraryAppData,
        Self::ContainersVms,
        Self::DevToolchains,
        Self::MobileSdks,
        Self::AiModels,
        Self::Homebrew,
        Self::Downloads,
        Self::DocumentsMedia,
        Self::Trash,
        Self::SystemData,
        Self::Other,
    ];

    pub fn from_u8(v: u8) -> Self {
        Self::ALL
            .get(usize::from(v))
            .copied()
            .unwrap_or(Self::Other)
    }

    pub fn id(self) -> &'static str {
        match self {
            Self::Applications => "apps",
            Self::Projects => "projects",
            Self::LibraryCaches => "library_caches",
            Self::LibraryAppData => "library_app_data",
            Self::ContainersVms => "containers_vms",
            Self::DevToolchains => "devtools",
            Self::MobileSdks => "mobile_sdks",
            Self::AiModels => "ai_models",
            Self::Homebrew => "homebrew",
            Self::Downloads => "downloads",
            Self::DocumentsMedia => "documents_media",
            Self::Trash => "trash",
            Self::SystemData => "system_data",
            Self::Other => "other",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Applications => "Applications",
            Self::Projects => "Projects & Code",
            Self::LibraryCaches => "Library Caches & Logs",
            Self::LibraryAppData => "Library App Data",
            Self::ContainersVms => "Containers & VMs",
            Self::DevToolchains => "Dev Toolchains & Caches",
            Self::MobileSdks => "Xcode, iOS & Android SDKs",
            Self::AiModels => "AI & ML Models",
            Self::Homebrew => "Homebrew",
            Self::Downloads => "Downloads",
            Self::DocumentsMedia => "Documents & Media",
            Self::Trash => "Trash",
            Self::SystemData => "System Data (/Library & /usr/local)",
            Self::Other => "Other users & system data",
        }
    }
}

#[derive(Debug, Clone, Copy)]
pub struct RegistryRule {
    pub id: &'static str,
    /// Relative to `$HOME` unless starting with `/`. Supports `*` and `**` segments.
    pub pattern: &'static str,
    pub category: StorageCategory,
    pub safety: SafetyClass,
    pub label: &'static str,
    pub note: &'static str,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Classification {
    pub rule_id: Option<&'static str>,
    pub category: StorageCategory,
    pub safety: SafetyClass,
    pub label: &'static str,
    pub note: &'static str,
}

/// Ordered highest-specificity first. Protected paths are checked before this table.
pub const RULES: &[RegistryRule] = &[
    RegistryRule {
        id: "trash",
        pattern: ".Trash/**",
        category: StorageCategory::Trash,
        safety: SafetyClass::Personal,
        label: "Trash",
        note: "Items moved to Trash. Empty Trash from Finder or Overview to reclaim.",
    },
    RegistryRule {
        id: "trash_root",
        pattern: ".Trash",
        category: StorageCategory::Trash,
        safety: SafetyClass::Personal,
        label: "Trash",
        note: "Items moved to Trash.",
    },
    RegistryRule {
        id: "docker_desktop",
        pattern: "Library/Containers/com.docker.docker/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "Docker Desktop",
        note: "Docker virtual disk and container runtime data.",
    },
    RegistryRule {
        id: "orbstack_group",
        pattern: "Library/Group Containers/HUAQ24HBR6.dev.orbstack/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "OrbStack",
        note: "OrbStack Linux VMs and Docker container images.",
    },
    RegistryRule {
        id: "orbstack_home",
        pattern: ".orbstack/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "OrbStack",
        note: "OrbStack data and socket state.",
    },
    RegistryRule {
        id: "colima",
        pattern: ".colima/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "Colima",
        note: "Colima container VM disks and config.",
    },
    RegistryRule {
        id: "lima",
        pattern: ".lima/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "Lima VMs",
        note: "Lima virtual machine images.",
    },
    RegistryRule {
        id: "podman",
        pattern: ".local/share/containers/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "Podman / Containers",
        note: "Podman/Buildah container images and volumes.",
    },
    RegistryRule {
        id: "utm",
        pattern: "Library/Containers/com.utmapp.UTM/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "UTM Virtual Machines",
        note: "UTM VM disk images.",
    },
    RegistryRule {
        id: "podman_config",
        pattern: ".config/containers/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "Podman Config",
        note: "Podman container configurations and registries.",
    },
    RegistryRule {
        id: "rancher_desktop_home",
        pattern: ".rd/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "Rancher Desktop",
        note: "Rancher Desktop VM disk images and k3s cluster data.",
    },
    RegistryRule {
        id: "rancher_desktop_support",
        pattern: "Library/Application Support/rancher-desktop/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "Rancher Desktop Data",
        note: "Rancher Desktop application support and configurations.",
    },
    RegistryRule {
        id: "parallels_home",
        pattern: "Parallels/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "Parallels VMs",
        note: "Parallels virtual machine images.",
    },
    RegistryRule {
        id: "parallels_lib",
        pattern: "Library/Parallels/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "Parallels Library",
        note: "Parallels configurations and support files.",
    },
    RegistryRule {
        id: "docker_home",
        pattern: ".docker/**",
        category: StorageCategory::ContainersVms,
        safety: SafetyClass::ContainerVm,
        label: "Docker CLI & Buildx",
        note: "Docker buildx cache, CLI contexts, and plugins.",
    },
    RegistryRule {
        id: "core_simulator_runtimes_user",
        pattern: "Library/Developer/CoreSimulator/Profiles/Runtimes/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Sdk,
        label: "Simulator Runtimes",
        note: "iOS/watchOS/tvOS/visionOS simulator runtimes (`xcrun simctl runtime delete`).",
    },
    RegistryRule {
        id: "core_simulator_runtimes_sys",
        pattern: "/Library/Developer/CoreSimulator/Profiles/Runtimes/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Sdk,
        label: "System Simulator Runtimes",
        note: "System-wide simulator runtimes.",
    },
    RegistryRule {
        id: "swiftpm_caches",
        pattern: "Library/Caches/org.swift.swiftpm/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::SafeCache,
        label: "SwiftPM Cache",
        note: "Swift Package Manager artifact and dependency cache.",
    },
    RegistryRule {
        id: "swiftpm_repos",
        pattern: "Library/org.swift.swiftpm/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Rebuildable,
        label: "SwiftPM Repositories",
        note: "Swift Package Manager repositories and manifests.",
    },
    RegistryRule {
        id: "xcode_derived",
        pattern: "Library/Developer/Xcode/DerivedData/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Rebuildable,
        label: "Xcode DerivedData",
        note: "Rebuilt by Xcode on next compile.",
    },
    RegistryRule {
        id: "xcode_previews",
        pattern: "Library/Developer/Xcode/UserData/Previews/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::SafeCache,
        label: "SwiftUI Previews",
        note: "Rebuilt automatically when opening SwiftUI previews.",
    },
    RegistryRule {
        id: "xcode_archives",
        pattern: "Library/Developer/Xcode/Archives/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Personal,
        label: "Xcode Archives",
        note: "App Store / TestFlight build archives and dSYMs.",
    },
    RegistryRule {
        id: "xcode_device_support",
        pattern: "Library/Developer/Xcode/*DeviceSupport/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Sdk,
        label: "Xcode DeviceSupport",
        note: "Debug symbols downloaded from connected Apple devices.",
    },
    RegistryRule {
        id: "core_simulator",
        pattern: "Library/Developer/CoreSimulator/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Sdk,
        label: "iOS Simulators",
        note: "Simulator devices and caches.",
    },
    RegistryRule {
        id: "android_sdk",
        pattern: "Library/Android/sdk/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Sdk,
        label: "Android SDK",
        note: "Android platforms, build tools, and system images.",
    },
    RegistryRule {
        id: "android_avd",
        pattern: ".android/avd/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Sdk,
        label: "Android Virtual Devices",
        note: "Android emulator userdata disks.",
    },
    RegistryRule {
        id: "android_studio_caches",
        pattern: "Library/Caches/Google/AndroidStudio*/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::SafeCache,
        label: "Android Studio Caches",
        note: "Android Studio IDE caches and indices.",
    },
    RegistryRule {
        id: "android_studio_support",
        pattern: "Library/Application Support/Google/AndroidStudio*/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Sdk,
        label: "Android Studio Config",
        note: "Android Studio plugins and configuration.",
    },
    RegistryRule {
        id: "cocoapods_cache",
        pattern: "Library/Caches/CocoaPods/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::SafeCache,
        label: "CocoaPods Cache",
        note: "Re-downloaded by `pod install`.",
    },
    RegistryRule {
        id: "ollama_models",
        pattern: ".ollama/models/**",
        category: StorageCategory::AiModels,
        safety: SafetyClass::AiModel,
        label: "Ollama Models",
        note: "Local LLM weights managed via `ollama rm`.",
    },
    RegistryRule {
        id: "huggingface_models",
        pattern: ".cache/huggingface/hub/models--*/**",
        category: StorageCategory::AiModels,
        safety: SafetyClass::AiModel,
        label: "Hugging Face Model Snapshot",
        note: "Downloaded weights for a specific Hugging Face model.",
    },
    RegistryRule {
        id: "huggingface_cache",
        pattern: ".cache/huggingface/**",
        category: StorageCategory::AiModels,
        safety: SafetyClass::AiModel,
        label: "Hugging Face Models",
        note: "Downloaded ML weights and datasets.",
    },
    RegistryRule {
        id: "lmstudio_models",
        pattern: ".lmstudio/models/**",
        category: StorageCategory::AiModels,
        safety: SafetyClass::AiModel,
        label: "LM Studio Models",
        note: "Local GGUF/MLX models.",
    },
    RegistryRule {
        id: "lmstudio_cache_models",
        pattern: ".cache/lm-studio/**",
        category: StorageCategory::AiModels,
        safety: SafetyClass::AiModel,
        label: "LM Studio Cache",
        note: "Local LM Studio models.",
    },
    RegistryRule {
        id: "torch_cache",
        pattern: ".cache/torch/**",
        category: StorageCategory::AiModels,
        safety: SafetyClass::AiModel,
        label: "PyTorch Model Cache",
        note: "Downloaded PyTorch weights.",
    },
    RegistryRule {
        id: "mlx_cache",
        pattern: ".cache/mlx/**",
        category: StorageCategory::AiModels,
        safety: SafetyClass::AiModel,
        label: "MLX Cache",
        note: "Apple MLX model weights.",
    },
    RegistryRule {
        id: "npm_cache",
        pattern: ".npm/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "npm Cache",
        note: "Re-downloaded on `npm install`.",
    },
    RegistryRule {
        id: "pnpm_store",
        pattern: "Library/pnpm/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "pnpm Store",
        note: "Content-addressable hardlinked store (`pnpm store prune`).",
    },
    RegistryRule {
        id: "yarn_cache",
        pattern: "Library/Caches/Yarn/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Yarn Cache",
        note: "Re-downloaded by Yarn.",
    },
    RegistryRule {
        id: "pip_cache",
        pattern: "Library/Caches/pip/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "pip Cache",
        note: "Re-downloaded by pip.",
    },
    RegistryRule {
        id: "uv_cache",
        pattern: ".cache/uv/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "uv Cache",
        note: "Re-downloaded by uv.",
    },
    RegistryRule {
        id: "bun_cache",
        pattern: ".bun/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Bun Toolchain & Cache",
        note: "Bun runtime and package install cache.",
    },
    RegistryRule {
        id: "cargo_registry",
        pattern: ".cargo/registry/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Cargo Registry Crates",
        note: "Downloaded crate sources and indexes (`cargo cache`).",
    },
    RegistryRule {
        id: "cargo_git",
        pattern: ".cargo/git/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Cargo Git Repos",
        note: "Git dependencies checked out by Cargo.",
    },
    RegistryRule {
        id: "cargo_toolchain",
        pattern: ".cargo/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Cargo Cache & Crates",
        note: "Cargo registry crates and installed binaries.",
    },
    RegistryRule {
        id: "rustup_downloads",
        pattern: ".rustup/downloads/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Rustup Downloads",
        note: "Temporary toolchain downloads and installers.",
    },
    RegistryRule {
        id: "rustup_toolchain",
        pattern: ".rustup/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Sdk,
        label: "Rustup Toolchains",
        note: "Installed Rust toolchains and docs.",
    },
    RegistryRule {
        id: "gradle_daemon",
        pattern: ".gradle/daemon/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Gradle Daemons",
        note: "Stopped Gradle daemon state and logs.",
    },
    RegistryRule {
        id: "gradle_wrapper",
        pattern: ".gradle/wrapper/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Gradle Wrapper",
        note: "Downloaded Gradle distributions.",
    },
    RegistryRule {
        id: "poetry_cache",
        pattern: "Library/Caches/pypoetry/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Poetry Cache",
        note: "Python wheels cached by Poetry.",
    },
    RegistryRule {
        id: "poetry_dot_cache",
        pattern: ".cache/pypoetry/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Poetry Cache (~/.cache)",
        note: "Python wheels cached by Poetry.",
    },
    RegistryRule {
        id: "conda_pkgs",
        pattern: ".conda/pkgs/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Conda Packages",
        note: "Conda package tarballs.",
    },
    RegistryRule {
        id: "miniconda_pkgs",
        pattern: "miniconda3/pkgs/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Miniconda Packages",
        note: "Miniconda package tarballs.",
    },
    RegistryRule {
        id: "anaconda_pkgs",
        pattern: "anaconda3/pkgs/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Anaconda Packages",
        note: "Anaconda package tarballs.",
    },
    RegistryRule {
        id: "go_build_cache",
        pattern: "Library/Caches/go-build/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Go Build Cache",
        note: "Go build artifacts (`go clean -cache`).",
    },
    RegistryRule {
        id: "deno_cache",
        pattern: "Library/Caches/deno/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Deno Cache",
        note: "Deno downloaded modules.",
    },
    RegistryRule {
        id: "deno_home",
        pattern: ".deno/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Deno Toolchain",
        note: "Deno environment and binaries.",
    },
    RegistryRule {
        id: "yarn_berry_cache",
        pattern: ".yarn/cache/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Yarn Berry Cache",
        note: "Yarn modern zip package cache.",
    },
    RegistryRule {
        id: "fnm_versions",
        pattern: ".local/share/fnm/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Sdk,
        label: "fnm Node Versions",
        note: "Fast Node Manager installed Node versions.",
    },
    RegistryRule {
        id: "mise_node_versions",
        pattern: ".local/share/mise/installs/node/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Sdk,
        label: "mise Node Versions",
        note: "mise installed Node runtimes.",
    },
    RegistryRule {
        id: "cypress_cache",
        pattern: "Library/Caches/Cypress/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Cypress Binary Cache",
        note: "Cypress browser testing binaries.",
    },
    RegistryRule {
        id: "composer_cache",
        pattern: "Library/Caches/composer/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Composer Cache",
        note: "PHP Composer package cache.",
    },
    RegistryRule {
        id: "composer_home",
        pattern: ".composer/cache/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Composer Cache (~/.composer)",
        note: "PHP Composer package cache.",
    },
    RegistryRule {
        id: "nuget_packages",
        pattern: ".nuget/packages/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "NuGet Packages",
        note: "Downloaded .NET packages.",
    },
    RegistryRule {
        id: "nvm_toolchain",
        pattern: ".nvm/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Sdk,
        label: "nvm Node Versions",
        note: "Installed Node.js runtimes.",
    },
    RegistryRule {
        id: "gradle_cache",
        pattern: ".gradle/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Gradle Caches & Distributions",
        note: "Gradle dependency caches and wrapper distributions.",
    },
    RegistryRule {
        id: "maven_repo",
        pattern: ".m2/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Maven Repository",
        note: "Downloaded JVM dependencies.",
    },
    RegistryRule {
        id: "go_mod_cache",
        pattern: "go/pkg/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Go Module Cache",
        note: "Re-downloaded by `go mod download`.",
    },
    RegistryRule {
        id: "pub_cache",
        pattern: ".pub-cache/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Dart Pub Cache",
        note: "Managed via `dart pub cache clean`.",
    },
    RegistryRule {
        id: "playwright_cache",
        pattern: "Library/Caches/ms-playwright/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Playwright Browsers",
        note: "Re-downloaded by `npx playwright install`.",
    },
    RegistryRule {
        id: "puppeteer_cache",
        pattern: ".cache/puppeteer/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Puppeteer Browsers",
        note: "Re-downloaded on demand.",
    },
    RegistryRule {
        id: "generic_dot_cache",
        pattern: ".cache/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::SafeCache,
        label: "Toolchain Cache (~/.cache)",
        note: "XDG developer caches.",
    },
    RegistryRule {
        id: "gemini_agent",
        pattern: ".gemini/**",
        category: StorageCategory::LibraryAppData,
        safety: SafetyClass::Personal,
        label: "Gemini / Antigravity Data",
        note: "Agent state, browser recordings, and task backups.",
    },
    RegistryRule {
        id: "vscode_dot",
        pattern: ".vscode/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Sdk,
        label: "VS Code Extensions",
        note: "Installed VS Code extensions.",
    },
    RegistryRule {
        id: "local_share",
        pattern: ".local/**",
        category: StorageCategory::DevToolchains,
        safety: SafetyClass::Rebuildable,
        label: "Local Toolchains (~/.local)",
        note: "pipx, mise, share data.",
    },
    RegistryRule {
        id: "project_node_modules",
        pattern: "**/node_modules/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "node_modules",
        note: "Restored by package manager install.",
    },
    RegistryRule {
        id: "project_next",
        pattern: "**/.next/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "Next.js build",
        note: "Rebuilt by `next build` / `next dev`.",
    },
    RegistryRule {
        id: "project_target",
        pattern: "**/target/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "Cargo / Maven target",
        note: "Rebuilt by compiler.",
    },
    RegistryRule {
        id: "project_venv",
        pattern: "**/.venv/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "Python virtualenv",
        note: "Recreated from lockfile/requirements.",
    },
    RegistryRule {
        id: "project_elixir_build",
        pattern: "**/_build/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "Elixir build",
        note: "Rebuilt by `mix compile`.",
    },
    RegistryRule {
        id: "project_elixir_deps",
        pattern: "**/deps/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "Elixir dependencies",
        note: "Fetched by `mix deps.get`.",
    },
    RegistryRule {
        id: "project_swiftpm_build",
        pattern: "**/.build/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "SwiftPM build",
        note: "Rebuilt by `swift build`.",
    },
    RegistryRule {
        id: "project_terraform",
        pattern: "**/.terraform/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "Terraform providers",
        note: "Re-downloaded by `terraform init`.",
    },
    RegistryRule {
        id: "project_zig_cache",
        pattern: "**/.zig-cache/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "Zig cache",
        note: "Rebuilt by `zig build`.",
    },
    RegistryRule {
        id: "project_zig_out",
        pattern: "**/zig-out/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "Zig output",
        note: "Rebuilt by `zig build`.",
    },
    RegistryRule {
        id: "project_ruby_bundle",
        pattern: "**/vendor/bundle/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Rebuildable,
        label: "Ruby vendor bundle",
        note: "Reinstalled by `bundle install`.",
    },
    RegistryRule {
        id: "brave_cache",
        pattern: "Library/Caches/BraveSoftware/Brave-Browser/**",
        category: StorageCategory::LibraryCaches,
        safety: SafetyClass::SafeCache,
        label: "Brave Browser Cache",
        note: "Brave web and shader cache.",
    },
    RegistryRule {
        id: "edge_cache",
        pattern: "Library/Caches/Microsoft Edge/**",
        category: StorageCategory::LibraryCaches,
        safety: SafetyClass::SafeCache,
        label: "Microsoft Edge Cache",
        note: "Edge web cache.",
    },
    RegistryRule {
        id: "arc_cache",
        pattern: "Library/Caches/company.thebrowser.Browser/**",
        category: StorageCategory::LibraryCaches,
        safety: SafetyClass::SafeCache,
        label: "Arc Browser Cache",
        note: "Arc web cache.",
    },
    RegistryRule {
        id: "firefox_cache",
        pattern: "Library/Caches/Firefox/**",
        category: StorageCategory::LibraryCaches,
        safety: SafetyClass::SafeCache,
        label: "Firefox Cache",
        note: "Firefox web and startup cache.",
    },
    RegistryRule {
        id: "zen_cache",
        pattern: "Library/Caches/Zen/**",
        category: StorageCategory::LibraryCaches,
        safety: SafetyClass::SafeCache,
        label: "Zen Browser Cache",
        note: "Zen web cache.",
    },
    RegistryRule {
        id: "safari_cache",
        pattern: "Library/Containers/com.apple.Safari/Data/Library/Caches/**",
        category: StorageCategory::LibraryCaches,
        safety: SafetyClass::SafeCache,
        label: "Safari Cache",
        note: "Safari web cache (requires Full Disk Access).",
    },
    RegistryRule {
        id: "library_caches",
        pattern: "Library/Caches/**",
        category: StorageCategory::LibraryCaches,
        safety: SafetyClass::SafeCache,
        label: "App Cache",
        note: "Regenerated by the app on next launch.",
    },
    RegistryRule {
        id: "library_logs",
        pattern: "Library/Logs/**",
        category: StorageCategory::LibraryCaches,
        safety: SafetyClass::SafeCache,
        label: "App Logs",
        note: "Diagnostic logs.",
    },
    RegistryRule {
        id: "library_app_data",
        pattern: "Library/**",
        category: StorageCategory::LibraryAppData,
        safety: SafetyClass::Personal,
        label: "Library App Data",
        note: "Application Support, Containers, Preferences, and App State.",
    },
    RegistryRule {
        id: "downloads",
        pattern: "Downloads/**",
        category: StorageCategory::Downloads,
        safety: SafetyClass::Personal,
        label: "Downloads",
        note: "Downloaded files and installers.",
    },
    RegistryRule {
        id: "downloads_root",
        pattern: "Downloads",
        category: StorageCategory::Downloads,
        safety: SafetyClass::Personal,
        label: "Downloads",
        note: "Downloaded files and installers.",
    },
    RegistryRule {
        id: "desktop_projects",
        pattern: "Desktop/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Personal,
        label: "Desktop",
        note: "Desktop files and projects.",
    },
    RegistryRule {
        id: "developer_projects",
        pattern: "Developer/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Personal,
        label: "Developer",
        note: "Developer workspace projects.",
    },
    RegistryRule {
        id: "projects_folder",
        pattern: "Projects/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Personal,
        label: "Projects",
        note: "Project repositories.",
    },
    RegistryRule {
        id: "code_folder",
        pattern: "Code/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Personal,
        label: "Code",
        note: "Code repositories.",
    },
    RegistryRule {
        id: "workspace_folder",
        pattern: "workspace/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Personal,
        label: "Workspace",
        note: "Project workspace.",
    },
    RegistryRule {
        id: "src_folder",
        pattern: "src/**",
        category: StorageCategory::Projects,
        safety: SafetyClass::Personal,
        label: "Source",
        note: "Source repositories.",
    },
    RegistryRule {
        id: "documents_media",
        pattern: "Documents/**",
        category: StorageCategory::DocumentsMedia,
        safety: SafetyClass::Personal,
        label: "Documents",
        note: "Personal documents.",
    },
    RegistryRule {
        id: "movies_media",
        pattern: "Movies/**",
        category: StorageCategory::DocumentsMedia,
        safety: SafetyClass::Personal,
        label: "Movies",
        note: "Video files.",
    },
    RegistryRule {
        id: "pictures_media",
        pattern: "Pictures/**",
        category: StorageCategory::DocumentsMedia,
        safety: SafetyClass::Personal,
        label: "Pictures",
        note: "Photo library and images.",
    },
    RegistryRule {
        id: "music_media",
        pattern: "Music/**",
        category: StorageCategory::DocumentsMedia,
        safety: SafetyClass::Personal,
        label: "Music",
        note: "Music and audio projects.",
    },
    RegistryRule {
        id: "applications_sys",
        pattern: "/Applications/**",
        category: StorageCategory::Applications,
        safety: SafetyClass::Personal,
        label: "Applications",
        note: "Installed macOS applications.",
    },
    RegistryRule {
        id: "applications_root",
        pattern: "/Applications",
        category: StorageCategory::Applications,
        safety: SafetyClass::Personal,
        label: "Applications",
        note: "Installed macOS applications.",
    },
    RegistryRule {
        id: "system_library_dev",
        pattern: "/Library/Developer/**",
        category: StorageCategory::MobileSdks,
        safety: SafetyClass::Sdk,
        label: "System Developer SDKs",
        note: "CoreSimulator runtimes and Command Line Tools.",
    },
    RegistryRule {
        id: "system_library",
        pattern: "/Library/**",
        category: StorageCategory::SystemData,
        safety: SafetyClass::Personal,
        label: "Shared /Library",
        note: "System-wide application support and frameworks.",
    },
    RegistryRule {
        id: "usr_local",
        pattern: "/usr/local/**",
        category: StorageCategory::SystemData,
        safety: SafetyClass::Personal,
        label: "Local Unix (/usr/local)",
        note: "System-wide local binaries and libraries.",
    },
];

/// Segment-aware glob match supporting `*` within a segment and `**` across segments.
pub fn glob_match(pattern: &str, path: &str) -> bool {
    let p_segs: Vec<&str> = pattern.split('/').filter(|s| !s.is_empty()).collect();
    let s_segs: Vec<&str> = path.split('/').filter(|s| !s.is_empty()).collect();
    match_segs(&p_segs, &s_segs)
}

fn match_segs(pat: &[&str], segs: &[&str]) -> bool {
    match (pat.first(), segs.first()) {
        (None, None) => true,
        (Some(&"**"), _) => {
            match_segs(&pat[1..], segs) || (!segs.is_empty() && match_segs(pat, &segs[1..]))
        }
        (Some(p), Some(s)) => seg_match(p, s) && match_segs(&pat[1..], &segs[1..]),
        _ => false,
    }
}

fn seg_match(pat: &str, text: &str) -> bool {
    if pat == "*" {
        return true;
    }
    let p: Vec<char> = pat.chars().collect();
    let t: Vec<char> = text.chars().collect();
    let (mut pi, mut ti) = (0usize, 0usize);
    let (mut star, mut match_ti) = (None, 0usize);
    while ti < t.len() {
        if pi < p.len() && p[pi] == t[ti] {
            pi += 1;
            ti += 1;
        } else if pi < p.len() && p[pi] == '*' {
            star = Some(pi);
            match_ti = ti;
            pi += 1;
        } else if let Some(sp) = star {
            pi = sp + 1;
            match_ti += 1;
            ti = match_ti;
        } else {
            return false;
        }
    }
    while pi < p.len() && p[pi] == '*' {
        pi += 1;
    }
    pi == p.len()
}

pub const RULE_NONE: u16 = u16::MAX;
pub const RULE_PROTECTED: u16 = u16::MAX - 1;
pub const RULE_HOMEBREW: u16 = u16::MAX - 2;

pub fn rule_id_from_idx(idx: u16) -> Option<&'static str> {
    match idx {
        RULE_NONE => None,
        RULE_PROTECTED => Some("protected"),
        RULE_HOMEBREW => Some("homebrew"),
        i => RULES.get(usize::from(i)).map(|r| r.id),
    }
}

pub fn classify_path(
    path: &Path,
    home: &Path,
    brew_prefix: Option<&str>,
    rules: &Rules,
) -> Classification {
    classify_path_indexed(path, home, brew_prefix, rules).0
}

pub fn classify_path_indexed(
    path: &Path,
    home: &Path,
    brew_prefix: Option<&str>,
    rules: &Rules,
) -> (Classification, u16) {
    // Protected checks always win first.
    let sensitive = path.components().any(|c| {
        let n = c.as_os_str().to_string_lossy();
        n == ".git" || n == ".ssh" || n.starts_with(".env")
    });
    if sensitive || rules.is_protected(path) {
        return (
            Classification {
                rule_id: Some("protected"),
                category: StorageCategory::Projects,
                safety: SafetyClass::Protected,
                label: "Protected",
                note: "Protected by safety rules; never deleted.",
            },
            RULE_PROTECTED,
        );
    }

    if let Some(prefix) = brew_prefix {
        let bp = Path::new(prefix);
        if path == bp || path.starts_with(bp) {
            return (
                Classification {
                    rule_id: Some("homebrew"),
                    category: StorageCategory::Homebrew,
                    safety: SafetyClass::Rebuildable,
                    label: "Homebrew",
                    note: "Homebrew cellar, casks, and caches.",
                },
                RULE_HOMEBREW,
            );
        }
    }

    let candidate = if let Ok(rel) = path.strip_prefix(home) {
        rel.to_string_lossy().into_owned()
    } else {
        path.to_string_lossy().into_owned()
    };

    if candidate.is_empty() {
        return (
            Classification {
                rule_id: None,
                category: StorageCategory::Other,
                safety: SafetyClass::Personal,
                label: "Home",
                note: "",
            },
            RULE_NONE,
        );
    }

    for (idx, rule) in RULES.iter().enumerate() {
        if glob_match(rule.pattern, &candidate) {
            return (
                Classification {
                    rule_id: Some(rule.id),
                    category: rule.category,
                    safety: rule.safety,
                    label: rule.label,
                    note: rule.note,
                },
                u16::try_from(idx).unwrap_or(RULE_NONE),
            );
        }
    }

    (
        Classification {
            rule_id: None,
            category: StorageCategory::Other,
            safety: SafetyClass::Personal,
            label: "Other",
            note: "",
        },
        RULE_NONE,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn glob_matcher_handles_double_and_single_stars() {
        assert!(glob_match(
            "Library/Caches/**",
            "Library/Caches/Google/Chrome"
        ));
        assert!(!glob_match("Library/Caches/**", "Library/Logs/app.log"));
        assert!(glob_match(
            "Library/Developer/Xcode/*DeviceSupport/**",
            "Library/Developer/Xcode/iOS DeviceSupport/17.5"
        ));
        assert!(glob_match(
            "**/node_modules",
            "Developer/app/packages/web/node_modules"
        ));
    }

    #[test]
    fn classifies_dev_paths_and_protections() {
        let home = Path::new("/Users/me");
        let rules = Rules::default();

        let protected = classify_path(
            Path::new("/Users/me/Desktop/Fameo/node_modules"),
            home,
            Some("/opt/homebrew"),
            &rules,
        );
        assert_eq!(protected.safety, SafetyClass::Protected);

        let git = classify_path(
            Path::new("/Users/me/Desktop/shop/.git/objects"),
            home,
            Some("/opt/homebrew"),
            &rules,
        );
        assert_eq!(git.safety, SafetyClass::Protected);

        let brew = classify_path(
            Path::new("/opt/homebrew/Cellar/node"),
            home,
            Some("/opt/homebrew"),
            &rules,
        );
        assert_eq!(brew.category, StorageCategory::Homebrew);

        let xcode = classify_path(
            Path::new("/Users/me/Library/Developer/Xcode/DerivedData/MyApp"),
            home,
            Some("/opt/homebrew"),
            &rules,
        );
        assert_eq!(xcode.category, StorageCategory::MobileSdks);
        assert_eq!(xcode.safety, SafetyClass::Rebuildable);

        let ollama = classify_path(
            Path::new("/Users/me/.ollama/models/blobs/sha256-abc"),
            home,
            Some("/opt/homebrew"),
            &rules,
        );
        assert_eq!(ollama.category, StorageCategory::AiModels);
        assert_eq!(ollama.safety, SafetyClass::AiModel);
    }

    #[test]
    fn classifies_expanded_dev_catalog() {
        let home = Path::new("/Users/me");
        let rules = Rules::default();

        let hf_model = classify_path(
            Path::new(
                "/Users/me/.cache/huggingface/hub/models--openai--whisper-large-v3/snapshots/abc",
            ),
            home,
            None,
            &rules,
        );
        assert_eq!(hf_model.category, StorageCategory::AiModels);
        assert_eq!(hf_model.safety, SafetyClass::AiModel);

        let rancher = classify_path(
            Path::new("/Users/me/.rd/virtual-machines"),
            home,
            None,
            &rules,
        );
        assert_eq!(rancher.category, StorageCategory::ContainersVms);
        assert_eq!(rancher.safety, SafetyClass::ContainerVm);

        let brave = classify_path(
            Path::new("/Users/me/Library/Caches/BraveSoftware/Brave-Browser/Default/Cache"),
            home,
            None,
            &rules,
        );
        assert_eq!(brave.category, StorageCategory::LibraryCaches);
        assert_eq!(brave.safety, SafetyClass::SafeCache);

        let swiftpm = classify_path(
            Path::new("/Users/me/Library/Caches/org.swift.swiftpm/manifests"),
            home,
            None,
            &rules,
        );
        assert_eq!(swiftpm.category, StorageCategory::MobileSdks);
        assert_eq!(swiftpm.safety, SafetyClass::SafeCache);

        let elixir_build = classify_path(
            Path::new("/Users/me/Projects/my_app/_build/prod"),
            home,
            None,
            &rules,
        );
        assert_eq!(elixir_build.category, StorageCategory::Projects);
        assert_eq!(elixir_build.safety, SafetyClass::Rebuildable);

        let cargo_reg = classify_path(
            Path::new("/Users/me/.cargo/registry/src/index.crates.io-6f17d22bba15001f"),
            home,
            None,
            &rules,
        );
        assert_eq!(cargo_reg.category, StorageCategory::DevToolchains);
        assert_eq!(cargo_reg.safety, SafetyClass::Rebuildable);
    }
}
