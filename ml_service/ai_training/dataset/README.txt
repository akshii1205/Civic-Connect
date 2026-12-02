Create these folders after downloading public datasets:

raw_sources/

The prepare_dataset.py script maps common source folder/class names to the Civic Connect labels.
Review the generated dataset before training. Do not blindly use mixed-label images.

Expected final structure:

dataset/
  train/<class>/...
  val/<class>/...
  test/<class>/...
