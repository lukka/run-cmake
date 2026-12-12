// Copyright (c) 2019-2020-2021-2023-2024-2025-2026 Luca Cappa
// Released under the term specified in file LICENSE.txt
// SPDX short identifier: MIT

import * as fs from 'fs'
import * as path from 'path'
import * as core from '@actions/core'
import * as actionlib from '@lukka/action-lib'
import * as baseutil from '@lukka/base-util-lib'
import * as cmakeaction from '../src/cmake-action'
import * as runcmakelib from '@lukka/run-cmake-lib'

jest.setTimeout(15 * 1000);
// Mocks entire action-lib module.
jest.mock("@lukka/run-cmake-lib");

describe('default log collection', () => {
    const action = fs.readFileSync(path.join(__dirname, '../action.yml'), 'utf8');
    const defaultValue = /^  logCollectionRegExps:\r?\n    default: (.+)$/m.exec(action);
    if (!defaultValue) {
        throw new Error('Missing logCollectionRegExps default in action.yml');
    }
    const defaultRegExps: string = JSON.parse(defaultValue[1]);
    const baseLib = new actionlib.ActionLib();

    function collectLogFiles(output: string): string[] {
        const logs: string[] = [];
        const collector = new baseutil.LogFileCollector(baseLib, defaultRegExps.split(';'), log => logs.push(log));
        collector.handleOutput(Buffer.from(output));
        return logs;
    }

    test.each([
        ['third_party/vcpkg/buildtrees/zlib/config-x64-linux.log', ''],
        ['vcpkg/buildtrees/zlib/config-x64-linux.log', 'Build failed:\r\n    '],
        ['./vcpkg/buildtrees/zlib/config-x64-linux.log', 'Build failed:\n    '],
        ['../vcpkg/buildtrees/zlib/config-x64-linux.log', 'Build failed:\n    '],
        ['/work tree/vcpkg/buildtrees/zlib/config-x64-linux.log', 'Build failed:\n    '],
        ['C:\\work\\vcpkg\\buildtrees\\zlib\\config-x64-windows.log', 'Build failed:\r\n    '],
    ])('collects %s', (logPath, prefix) => {
        expect(collectLogFiles(prefix + logPath + '\n')).toEqual([logPath]);
    });

    test('ignores paths embedded in CMake diagnostics', () => {
        const output = '-- Loading CMake variables from /work/vcpkg/buildtrees/zlib/vars.cmake.log\n'
            + '-- Loading CMake variables from third_party/vcpkg/buildtrees/zlib/vars.cmake.log\n';
        expect(collectLogFiles(output)).toEqual([]);
    });
});

describe('run-cmake unit tests', () => {
    test('run without exception', async () => {
        await cmakeaction.main();
    });

    test('run with exception, it must fail', async () => {
        // Arrange
        const setFailedMock = jest.spyOn(core, "setFailed");
        jest.spyOn(runcmakelib.CMakeRunner, "run").mockImplementation(() => { throw new Error(); })
        // Act
        await cmakeaction.main();

        // The failure sets an exit code different than 0, and this will fail `npm run test`.
        // On node20+ on Linux/Windows (but not on macOS) this leads to a failing exit 
        // code: https://github.com/jestjs/jest/issues/14501
        process.exitCode = 0;

        // Assert
        expect(setFailedMock).toBeCalledTimes(1);
    });

});
