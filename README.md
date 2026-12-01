## What is this?

fSpy is an open source, cross platform app for still image camera matching. See [fspy.io](https://fspy.io) for more info. The source code is available under the GPL license.

![fSpy screenshot](screenshot.jpg)

## Backstory

Once upon a time I wrote BLAM, a [Blender](https://blender.org) add-on for still image camera calibration that, despite its clunky UI, has gained some popularity in the Blender community. fSpy is an attempt to bring BLAM's functionality to a wider audience in the form of a stand alone app.

## Using the computed camera parameters in other applications

In theory, camera parameters computed by fSpy could be used in any application that has a notion of a 3D camera and provides some way of setting the camera parameters. If you're a Blender user, have a look at the [offical fSpy importer add-on](https://github.com/stuffmatic/fSpy-Blender). If you're using an application without a dedicated importer, you may still be able to manually copy the camera parameters from fSpy.

Interested in writing an importer for your favorite application? Then the [fSpy project file format spec](https://github.com/stuffmatic/fSpy/blob/develop/project_file_format.md) is a good starting point.


## Building and running

The following instructions are for developers. If you just want to run the app, [download the latest executable for your platform](https://github.com/stuffmatic/fSpy/releases).

fSpy is written in [TypeScript](https://www.typescriptlang.org) using [Electron](https://electronjs.org), [React](https://reactjs.org) and [Redux](https://redux.js.org), and built with [electron-vite](https://electron-vite.org). [Visual Studio Code](https://code.visualstudio.com) is recommended for a pleasant editing experience.

The required Node and Yarn versions are pinned in `package.json`. With [Volta](https://volta.sh) installed they are picked up automatically; otherwise use Node 22.12+ and Yarn 1.

To install necessary dependencies, run

```
yarn
```

The `src` folder is organized as follows

* `main` - the [Electron main process](https://www.electronjs.org/docs/latest/tutorial/process-model): windows, menus, dialogs and file IO
* `preload` - the preload script, which exposes a small API (`window.fspy`, see `src/shared/fspy-api.ts`) to the renderer
* `gui` - the renderer process (the React app). It runs sandboxed with context isolation, so it has no direct access to Node or Electron APIs; use `window.fspy` instead
* `cli` - the command line interface, which runs in the main process

To run the app in development mode, run

```
yarn dev
```

This starts a Vite dev server and an Electron instance. Changes to GUI code reload the window automatically, and changes to main process or preload code rebuild and restart the app automatically.

Other useful commands

* `yarn test` - run the tests ([Vitest](https://vitest.dev))
* `yarn typecheck` - type check all code
* `yarn lint` - lint all code ([ESLint](https://eslint.org) with [neostandard](https://github.com/neostandard/neostandard))
* `yarn build` - production build to `out/`, and `yarn preview` to run it


## Blender importer

The `blender` folder contains the Blender add-on that imports fSpy projects, including multi-image projects with markers. See [blender/README.md](blender/README.md).

## Creating binaries for distribution

To create executables for distribution, run

```
yarn dist
```

which invokes [Electron builder](https://github.com/electron-userland/electron-builder). Use `yarn dist-preview` for a quick unpacked build of the current platform in `dist/`.
