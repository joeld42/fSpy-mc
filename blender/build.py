"""
Builds the add-on as a Blender extension zip in dist/, which can be
installed with Edit > Preferences > Get Extensions > Install from Disk.

    python build.py

Uses Blender's own builder if BLENDER is set to a Blender executable
(which also validates the manifest), else zips the add-on directly.
"""

import os
import subprocess
import sys
import tomllib
import zipfile

here = os.path.dirname(os.path.abspath(__file__))
source_dir = os.path.join(here, 'fspy_blender')
dist_dir = os.path.join(here, 'dist')

with open(os.path.join(source_dir, 'blender_manifest.toml'), 'rb') as f:
    manifest = tomllib.load(f)
archive_path = os.path.join(dist_dir, manifest['id'] + '-' + manifest['version'] + '.zip')
os.makedirs(dist_dir, exist_ok=True)

blender = os.environ.get('BLENDER')
if blender:
    subprocess.run([
        blender, '--command', 'extension', 'build',
        '--source-dir', source_dir,
        '--output-filepath', archive_path
    ], check=True)
else:
    with zipfile.ZipFile(archive_path, 'w', zipfile.ZIP_DEFLATED) as archive:
        for name in sorted(os.listdir(source_dir)):
            if name.endswith('.py') or name == 'blender_manifest.toml':
                archive.write(os.path.join(source_dir, name), name)
print('Built', os.path.relpath(archive_path, here))
