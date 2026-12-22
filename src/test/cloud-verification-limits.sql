-- Run with privileged Cloud SQL access. Every fixture is rolled back, including failures.
DO $$ DECLARE r text; BEGIN
  BEGIN
    DELETE FROM public.cloud_verifications WHERE created_at > now()-interval '24 hours';
    r:=public.reserve_cloud_verification(gen_random_uuid(),'967770000000',repeat('a',64),repeat('b',64));
    ASSERT r='unlinked', 'Unlinked phones must not reserve a send';
    r:=public.reserve_cloud_verification(gen_random_uuid(),'967773590979',repeat('a',64),repeat('b',64));
    ASSERT r='reserved', 'A linked phone may reserve a send';
    r:=public.reserve_cloud_verification(gen_random_uuid(),'967773590979',repeat('a',64),repeat('b',64));
    ASSERT r='cooldown', 'Wait 60 seconds between sends';
    UPDATE public.cloud_verifications SET created_at=now()-interval '2 minutes' WHERE requester_hash=repeat('b',64);
    INSERT INTO public.cloud_verifications(phone,code_hash,expires_at,created_at,requester_hash)
      SELECT '967773590979',repeat('a',64),now()+interval '5 minutes',now()-interval '2 minutes',repeat('b',64) FROM generate_series(1,2);
    r:=public.reserve_cloud_verification(gen_random_uuid(),'967773590979',repeat('a',64),repeat('c',64));
    ASSERT r='limited', 'At most three sends per phone per hour';
    UPDATE public.cloud_verifications SET phone='967770000000' WHERE requester_hash=repeat('b',64);
    INSERT INTO public.cloud_verifications(phone,code_hash,expires_at,requester_hash)
      SELECT '967770000000',repeat('a',64),now()+interval '5 minutes',repeat('b',64) FROM generate_series(1,2);
    r:=public.reserve_cloud_verification(gen_random_uuid(),'967773590979',repeat('a',64),repeat('b',64));
    ASSERT r='limited', 'At most five sends per requester per hour';
    INSERT INTO public.cloud_verifications(phone,code_hash,expires_at)
      SELECT '967770000000',repeat('a',64),now()+interval '5 minutes' FROM generate_series(1,25);
    r:=public.reserve_cloud_verification(gen_random_uuid(),'967773590979',repeat('a',64),repeat('c',64));
    ASSERT r='limited', 'At most thirty sends globally per hour';
    UPDATE public.cloud_verifications SET created_at=now()-interval '2 hours' WHERE created_at>now()-interval '24 hours';
    INSERT INTO public.cloud_verifications(phone,code_hash,expires_at,created_at)
      SELECT '967770000000',repeat('a',64),now()+interval '5 minutes',now()-interval '2 hours' FROM generate_series(1,30);
    r:=public.reserve_cloud_verification(gen_random_uuid(),'967773590979',repeat('a',64),repeat('c',64));
    ASSERT r='limited', 'At most sixty sends globally per day';
    RAISE EXCEPTION USING ERRCODE='Z0001', MESSAGE='Rollback successful test';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
  END;
END $$;
