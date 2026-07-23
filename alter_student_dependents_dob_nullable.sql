-- Make date_of_birth optional on student_dependents.
-- Admins may add a minor before the parent provides the DOB; it should be
-- updated later. NULL DOB rows are treated as distinct by the existing
-- uq_parent_child unique key, so duplicate-protection is handled in the
-- application layer (see /dependents POST handler).
ALTER TABLE sjincdb.student_dependents
    MODIFY date_of_birth DATE NULL;
