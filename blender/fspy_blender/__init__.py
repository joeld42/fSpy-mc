# fSpy Blender importer
# Copyright (C) 2018 - Per Gantelius
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with this program.  If not, see <http://www.gnu.org/licenses/>.

# Add-on metadata is in blender_manifest.toml (Blender 4.2+ extension format)

# fspy.py has no Blender dependencies, so the unit tests can import it with
# plain Python. Only load the Blender parts when running inside Blender
try:
    import bpy
except ImportError:
    bpy = None

if bpy is not None:
    if "addon" in locals():
        import importlib
        importlib.reload(fspy)  # noqa: F821
        importlib.reload(addon)  # noqa: F821
    else:
        from . import fspy
        from . import addon

    classes = (
        addon.ImportfSpyProject,
        addon.FSPY_FH_import,
        addon.FSPY_OT_use_camera_resolution,
    )

    def menu_func_import(self, context):
        self.layout.operator(addon.ImportfSpyProject.bl_idname, text="fSpy (.fspy)")

    def menu_func_cameras(self, context):
        self.layout.operator(addon.FSPY_OT_use_camera_resolution.bl_idname)

    def register():
        for cls in classes:
            bpy.utils.register_class(cls)
        bpy.types.TOPBAR_MT_file_import.append(menu_func_import)
        bpy.types.VIEW3D_MT_view_cameras.append(menu_func_cameras)

    def unregister():
        bpy.types.VIEW3D_MT_view_cameras.remove(menu_func_cameras)
        bpy.types.TOPBAR_MT_file_import.remove(menu_func_import)
        for cls in reversed(classes):
            bpy.utils.unregister_class(cls)
