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

    it("blocks direct status transition to interview even after integration", () => {
        expect(canTransitionApplicationStatus("SHORTLISTED", "INTERVIEW")).toBe(false);
        expect(canTransitionApplicationStatus("SHORTLISTED", "INTERVIEW", true)).toBe(false);
    });

    it("allows only final decisions after a recorded interview result", () => {
        expect(getAllowedApplicationTransitions("INTERVIEW", true)).toEqual(["ACCEPTED", "REJECTED"]);
        for (const target of statuses) {
            expect(canTransitionApplicationStatus("INTERVIEW", target, true))
                .toBe(target === "ACCEPTED" || target === "REJECTED");
        }
    });

    it("blocks final interview decisions when result is missing or false", () => {
        expect(getAllowedApplicationTransitions("INTERVIEW", false)).toEqual([]);
        expect(canTransitionApplicationStatus("INTERVIEW", "ACCEPTED")).toBe(false);
        expect(canTransitionApplicationStatus("INTERVIEW", "REJECTED", false)).toBe(false);
    });

    it("does not reopen terminal applications when an interview result exists", () => {
        for (const status of ["ACCEPTED", "REJECTED", "CANCELLED"] as const) {
            expect(getAllowedApplicationTransitions(status, true)).toEqual([]);
        }
    });
});
