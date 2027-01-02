<!-- markdownlint-disable --><!-- textlint-disable -->
# 📓 Changelog
All notable changes to this project will be documented in this file. See
[Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [0.3.0](https://github.com/JanSzewczyk/szumworks/compare/v0.2.0...v0.3.0) (2027-01-02)

### Features

* **web:** make each tab of the project page a page of its own ([1252aa8](https://github.com/JanSzewczyk/szumworks/commit/1252aa8d353f10a2d4a35a6d3b770a9a9beafcaa))
* **web:** set a project's automatic merging and notes on its own page ([8f386d6](https://github.com/JanSzewczyk/szumworks/commit/8f386d6cc8ca8ed600309096263b41fc91ef2b0b))

### Documentation

* point the readme to the project's configuration ([d6f1f81](https://github.com/JanSzewczyk/szumworks/commit/d6f1f815242543f904a87460361bd07c205efb4a))

### Continuous Integration

* fail the release early when the deploy key is missing ([41456ec](https://github.com/JanSzewczyk/szumworks/commit/41456ec8c4834c64332cc38faf5c939f95074e17))

## [0.2.0](https://github.com/JanSzewczyk/szumworks/compare/v0.1.0...v0.2.0) (2027-01-02)

### Features

* **catalog:** describe what a model-based scan returns ([b2b1a66](https://github.com/JanSzewczyk/szumworks/commit/b2b1a66608f70c6a315cd39ac737a332ec9fb956))
* **catalog:** have a model read the repository that is scanned ([9a36ae1](https://github.com/JanSzewczyk/szumworks/commit/9a36ae155a823941d9c82d52c06f5c30e40c7a65))
* **server:** add the cause to the guard's ci and gate tasks ([117d8f7](https://github.com/JanSzewczyk/szumworks/commit/117d8f7099689f3f1dd3f8d1d7ddedc8d9f63263))
* **team:** propose the agents the scan chose for each module ([1530868](https://github.com/JanSzewczyk/szumworks/commit/153086862f4e31eeaf16efb9a122902442f73d84))
* **web:** show the version of the app in the menu and the settings ([2588ef5](https://github.com/JanSzewczyk/szumworks/commit/2588ef50d7db89bbd1c4726b67548b0d85ea8e93))
* **web:** show where a proposed value is from and stop a scan that is left ([a66ca11](https://github.com/JanSzewczyk/szumworks/commit/a66ca11a3652ee3183e7c084a0fbf3161b505788))

### Bug Fixes

* **catalog:** propose what CI sets and count the gate of the repository ([f5e276b](https://github.com/JanSzewczyk/szumworks/commit/f5e276b511bcf51a65d6b63c6ce8f23bd1c7177c))

### Performance Improvements

* **web:** look up replaced commands in sets ([3f12b7e](https://github.com/JanSzewczyk/szumworks/commit/3f12b7eb2c8dee0cb224a5a5f9d5589b776134a6))

### Documentation

* describe how versions are made and the deploy key they need ([e63174a](https://github.com/JanSzewczyk/szumworks/commit/e63174a50f44ee58ba74d2e1feff752bb1bc7ce1))
* describe the model-based scan and drop technology profiles ([634745c](https://github.com/JanSzewczyk/szumworks/commit/634745cb0d34fc5a4a1e4fc58f94b7e90a2f19c5))

### Code Refactoring

* remove technology profiles ([5f7f88c](https://github.com/JanSzewczyk/szumworks/commit/5f7f88c24d7129b233271f4fffa263d71677ac12))

### Tests

* **web:** load the activity chart before its stories are tested ([cdac9e6](https://github.com/JanSzewczyk/szumworks/commit/cdac9e6e3916a8e221b3d00fea34a68e7f3b33ab))
* **web:** load the flow graph before its stories are tested ([b5a306e](https://github.com/JanSzewczyk/szumworks/commit/b5a306eac0bf96adfaa76c23ef20d895b604645f))
* **web:** remove modules from the middle of an open form ([3e32f59](https://github.com/JanSzewczyk/szumworks/commit/3e32f59647b082ee5777f899918d374ce3723302))

### Build System

* **deps-dev:** update the shared release config to 3.0.1 ([a780723](https://github.com/JanSzewczyk/szumworks/commit/a7807236cd2757e3a62a989de23fab2236b26ca7))

### Continuous Integration

* release one version of the whole app with semantic-release ([e70a268](https://github.com/JanSzewczyk/szumworks/commit/e70a2680d5f0db930a897e4c9d5d564e830058c9))
* use the shared release config as it is ([b602cd7](https://github.com/JanSzewczyk/szumworks/commit/b602cd72efbf4d638c22f8d1757840a2f95277f3))
