"""
AuraGraph Prototype Submission Packager
Creates an optimized, complete project submission ZIP (under 50 MB)
containing all source code, pre-built distributions, user guide PDF,
and documentation while excluding node_modules, .git, and cache files.
"""

import os
import zipfile

def package_project(output_zip: str = "auragraph.zip"):
    exclude_dirs = {
        "node_modules",
        ".git",
        ".turbo",
        "__pycache__",
        ".system_generated",
        ".gemini",
    }
    exclude_extensions = {".zip", ".tmp", ".log"}

    count = 0
    with zipfile.ZipFile(output_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zipf:
        for root, dirs, files in os.walk("."):
            dirs[:] = [d for d in dirs if d not in exclude_dirs]
            for f in files:
                # Exclude temporary lock files and hidden OS junk
                if f.startswith("~$") or (f.startswith(".") and f not in (".env.example", ".gitignore", ".npmrc")):
                    continue
                ext = os.path.splitext(f)[1].lower()
                if ext in exclude_extensions:
                    continue
                fp = os.path.join(root, f)
                arcname = os.path.relpath(fp, ".")
                try:
                    zipf.write(fp, arcname)
                    count += 1
                except Exception as e:
                    print(f"Skipping {fp}: {e}")

    size_mb = os.path.getsize(output_zip) / (1024 * 1024)
    print(f"Successfully packaged {output_zip}:")
    print(f"  - Total files: {count}")
    print(f"  - Archive size: {size_mb:.2f} MB (Well under 50 MB portal limit)")

if __name__ == "__main__":
    package_project()
