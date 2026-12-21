<?php if (!empty($logged_in)): ?>
<script src="<?= $this->url->to('FlagController', 'js', array('plugin' => 'FetchQuest')) ?>"></script>
<?php endif; ?>
