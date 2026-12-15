import { describe, expect, it } from "vitest";
import {
    ApplicationStatus,
    getAllowedApplicationTransitions,
    canTransitionApplicationStatus
} from "./recruiter-application.model";

describe("Application Status Policy - SCRUM-32", () => {
    const cases: [ApplicationStatus, ApplicationStatus[]][] = [
        ["APPLIED", ["UNDER_REVIEW"]],
        ["UNDER_REVIEW", ["SHORTLISTED", "REJECTED"]],
        ["SHORTLISTED", ["REJECTED"]],
        ["INTERVIEW", []],
        ["ACCEPTED", []],
        ["REJECTED", []],
        ["CANCELLED", []]
    ];

    const statuses: ApplicationStatus[] = cases.map(item => item[0]);

    it.each(cases)("returns allowed actions for %s", (status, expected) => {
        expect(getAllowedApplicationTransitions(status)).toEqual(expected);
    });

    it.each(cases)("validates every possible target from %s", (status, allowed) => {
        for (const target of statuses) {
            expect(canTransitionApplicationStatus(status, target))
                .toBe(allowed.includes(target));
        }
    });

    it.each(statuses)("rejects same-status transition for %s", status => {
        expect(canTransitionApplicationStatus(status, status)).toBe(false);
    });

    it("blocks skipping directly from applied to shortlisted", () => {
        expect(canTransitionApplicationStatus("APPLIED", "SHORTLISTED")).toBe(false);
    });

    it("blocks interview action until interview integration is ready", () => {
        expect(canTransitionApplicationStatus("SHORTLISTED", "INTERVIEW")).toBe(false);
    });
});
