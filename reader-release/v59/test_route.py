import pathlib,subprocess,tempfile
p=pathlib.Path(__file__).resolve().parent
with tempfile.TemporaryDirectory() as d:
    r=pathlib.Path(d)
    # Exercise actual PHP branch dispatch with an isolated harmless fixture.
    (r/'passkey.php').write_bytes((p/'passkey.php').read_bytes())
    (r/'reader-passkey-v59.php').write_text("<?php echo defined('AVE_READER_CANONICAL_ENTRY_V59')?'READER_ONLY':'FAIL';")
    (r/'server-core.php').write_text("<?php echo 'ORIGINAL_ADMIN_FLOW';exit;")
    for query,expected in [("['reader_sso'=>'v59']",'READER_ONLY'),("[]",'ORIGINAL_ADMIN_FLOW'),("['reader_sso'=>'other']",'ORIGINAL_ADMIN_FLOW'),("['reader_sso'=>['v59']]",'ORIGINAL_ADMIN_FLOW')]:
        x=subprocess.check_output(['php','-r',f"$_GET={query};require {str(r/'passkey.php')!r};"],text=True)
        assert x==expected,(query,x)
print('V59_CANONICAL_ROUTE_AND_ADMIN_ISOLATION_PASS')
